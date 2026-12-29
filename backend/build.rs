// Migrations are embedded in the binary, so rebuild when they change.
fn main() {
    println!("cargo:rerun-if-changed=migrations");
}
