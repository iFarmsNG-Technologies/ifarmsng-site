//! The contact form's data: what the browser sends, and the rules for accepting it.

use serde::{Deserialize, Serialize, Serializer};
use uuid::Uuid;

/// Must match the `value`s of `inquiryOptions` in the frontend's `content.ts`.
const INQUIRY_TYPES: [&str; 8] = [
    "general",
    "commodity",
    "strategic_partnership",
    "investment",
    "farming_services",
    "agro_processing",
    "farmer_support",
    "other",
];

/// The JSON body as submitted. Text fields default to empty so that a missing
/// field gets the same friendly message as a blank one.
#[derive(Deserialize)]
pub struct InquiryForm {
    pub submission_id: Uuid,
    #[serde(default)]
    pub full_name: String,
    #[serde(default)]
    pub company: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub phone: String,
    #[serde(default)]
    pub inquiry_type: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub message: String,
    #[serde(default)]
    pub consent: String,
    /// Honeypot: hidden from people, so only bots fill it in.
    #[serde(default)]
    pub website: String,
}

/// An inquiry that passed validation, with surrounding whitespace removed.
#[derive(Debug)]
pub struct Inquiry {
    pub submission_id: Uuid,
    pub full_name: String,
    pub company: Option<String>,
    pub email: String,
    pub phone: Option<String>,
    pub inquiry_type: String,
    pub subject: String,
    pub message: String,
}

/// Field name and message pairs, serialized as a JSON object. Kept in the order
/// the form displays them because the browser focuses the first one.
#[derive(Debug, Default)]
pub struct FieldErrors(Vec<(&'static str, String)>);

impl Serialize for FieldErrors {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_map(self.0.iter().map(|(field, message)| (field, message)))
    }
}

impl FieldErrors {
    fn add(&mut self, field: &'static str, message: impl Into<String>) {
        self.0.push((field, message.into()));
    }

    /// Trims a value and checks it. `required` is the message to show if it is blank.
    fn text(
        &mut self,
        field: &'static str,
        value: &str,
        max_chars: usize,
        required: Option<&str>,
        is_valid: impl Fn(&str) -> Result<(), &'static str>,
    ) -> String {
        let value = value.trim();
        if value.is_empty() {
            if let Some(message) = required {
                self.add(field, message);
            }
        } else if value.chars().count() > max_chars {
            self.add(field, format!("Please use at most {max_chars} characters."));
        } else if let Err(message) = is_valid(value) {
            self.add(field, message);
        }
        value.to_owned()
    }
}

impl InquiryForm {
    pub fn is_spam(&self) -> bool {
        !self.website.trim().is_empty()
    }

    pub fn validate(self) -> Result<Inquiry, FieldErrors> {
        let mut errors = FieldErrors::default();

        // Same order as the form.
        let full_name = errors.text(
            "full_name",
            &self.full_name,
            100,
            Some("Please enter your full name."),
            single_line,
        );
        let company = errors.text("company", &self.company, 150, None, single_line);
        let email = errors.text(
            "email",
            &self.email,
            254,
            Some("Please enter your email address."),
            email_address,
        );
        let phone = errors.text("phone", &self.phone, 30, None, phone_number);
        if !INQUIRY_TYPES.contains(&self.inquiry_type.as_str()) {
            errors.add("inquiry_type", "Please select an inquiry type.");
        }
        let subject = errors.text(
            "subject",
            &self.subject,
            150,
            Some("Please enter a subject."),
            single_line,
        );
        let message = errors.text(
            "message",
            &self.message,
            5000,
            Some("Please enter your message."),
            multi_line,
        );
        if self.consent != "on" {
            errors.add(
                "consent",
                "Please agree to the Privacy Policy so we can respond to you.",
            );
        }

        if !errors.0.is_empty() {
            return Err(errors);
        }
        Ok(Inquiry {
            submission_id: self.submission_id,
            full_name,
            company: Some(company).filter(|s| !s.is_empty()),
            email,
            phone: Some(phone).filter(|s| !s.is_empty()),
            inquiry_type: self.inquiry_type,
            subject,
            message,
        })
    }
}

const BAD_CHARACTERS: &str = "Please remove any unusual characters.";

fn single_line(value: &str) -> Result<(), &'static str> {
    if value.chars().any(char::is_control) {
        return Err(BAD_CHARACTERS);
    }
    Ok(())
}

fn multi_line(value: &str) -> Result<(), &'static str> {
    if value
        .chars()
        .any(|c| c.is_control() && !matches!(c, '\n' | '\r' | '\t'))
    {
        return Err(BAD_CHARACTERS);
    }
    Ok(())
}

/// Catches typos only. Whether the address exists is known only by writing to it.
fn email_address(value: &str) -> Result<(), &'static str> {
    let valid = !value.chars().any(|c| c.is_whitespace() || c.is_control())
        && value.split_once('@').is_some_and(|(local, domain)| {
            !local.is_empty()
                && !domain.contains('@')
                && domain.contains('.')
                && domain.split('.').all(|label| !label.is_empty())
        });
    if valid {
        Ok(())
    } else {
        Err("Please enter a valid email address.")
    }
}

/// Lenient on formatting, e.g. "+234 (0)803 000 0000 ext 2".
fn phone_number(value: &str) -> Result<(), &'static str> {
    single_line(value)?;
    if value.chars().filter(char::is_ascii_digit).count() < 7 {
        return Err("Please enter a valid phone number.");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn form() -> InquiryForm {
        InquiryForm {
            submission_id: Uuid::nil(),
            full_name: " Ada Obi ".into(),
            company: "  ".into(),
            email: "ada@example.com".into(),
            phone: "+234 (0)803 000 0000".into(),
            inquiry_type: "commodity".into(),
            subject: "Rice supply".into(),
            message: "Hello,\nWe need rice.".into(),
            consent: "on".into(),
            website: String::new(),
        }
    }

    fn error_fields(form: InquiryForm) -> Vec<&'static str> {
        form.validate()
            .map(|_| Vec::new())
            .unwrap_or_else(|e| e.0.into_iter().map(|(field, _)| field).collect())
    }

    #[test]
    fn trims_text_and_drops_blank_optional_fields() {
        let inquiry = form().validate().unwrap();
        assert_eq!(inquiry.full_name, "Ada Obi");
        assert_eq!(inquiry.company, None);
        assert_eq!(inquiry.phone.as_deref(), Some("+234 (0)803 000 0000"));
    }

    #[test]
    fn reports_every_missing_field_in_form_order() {
        let empty = InquiryForm {
            full_name: String::new(),
            company: String::new(),
            email: String::new(),
            phone: String::new(),
            inquiry_type: String::new(),
            subject: String::new(),
            message: "  \n ".into(),
            consent: String::new(),
            ..form()
        };
        let expected = [
            "full_name",
            "email",
            "inquiry_type",
            "subject",
            "message",
            "consent",
        ];
        assert_eq!(error_fields(empty), expected);
    }

    #[test]
    fn checks_email_addresses() {
        for good in ["a@b.co", "ada.obi+farm@mail.example.com.ng"] {
            assert!(email_address(good).is_ok(), "{good}");
        }
        for bad in [
            "ada", "ada@", "@b.co", "a@b", "a@b.", "a@.co", "a@b@c.co", "a b@c.co",
        ] {
            assert!(email_address(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn length_limits_count_characters_not_bytes() {
        let name = |n| InquiryForm {
            full_name: "ọ".repeat(n),
            ..form()
        };
        assert!(error_fields(name(100)).is_empty());
        assert_eq!(error_fields(name(101)), ["full_name"]);
    }

    #[test]
    fn rejects_control_characters() {
        // PostgreSQL cannot store NUL, and line breaks in a subject enable
        // header injection once inquiries are emailed.
        let bad = InquiryForm {
            subject: "Hi\r\nBcc: x@example.com".into(),
            message: "nul \0 byte".into(),
            ..form()
        };
        assert_eq!(error_fields(bad), ["subject", "message"]);
    }
}
