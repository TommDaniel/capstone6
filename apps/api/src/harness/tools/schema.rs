//! Server-side validation of tool arguments against the tool's JSON Schema (REGRAS §4: not every
//! provider honours `strict`). Supports the subset our tools use: object/properties/required/
//! additionalProperties, string/integer/number/boolean/array, enum, min/maxLength, minimum/maximum, maxItems.

use serde_json::{Map, Value};

pub fn validate(schema: &Value, value: &Value) -> Result<(), Vec<String>> {
    let mut errors = Vec::new();
    check(schema, value, "argumentos", &mut errors);

    if errors.is_empty() { Ok(()) } else { Err(errors) }
}

fn check(schema: &Value, value: &Value, path: &str, errors: &mut Vec<String>) {
    if let Some(expected) = schema.get("type").and_then(Value::as_str)
        && !has_type(value, expected)
    {
        errors.push(format!("{path}: esperado {expected}"));
        return;
    }

    check_enum(schema, value, path, errors);

    match value {
        Value::Object(object) => check_object(schema, object, path, errors),
        Value::String(text) => check_string(schema, text, path, errors),
        Value::Number(number) => check_number(schema, number.as_f64().unwrap_or(0.0), path, errors),
        Value::Array(items) => check_array(schema, items, path, errors),
        _ => {}
    }
}

fn has_type(value: &Value, expected: &str) -> bool {
    match expected {
        "object" => value.is_object(),
        "string" => value.is_string(),
        "integer" => value.is_i64() || value.is_u64(),
        "number" => value.is_number(),
        "boolean" => value.is_boolean(),
        "array" => value.is_array(),
        "null" => value.is_null(),
        _ => true,
    }
}

fn check_enum(schema: &Value, value: &Value, path: &str, errors: &mut Vec<String>) {
    if let Some(options) = schema.get("enum").and_then(Value::as_array)
        && !options.contains(value)
    {
        errors.push(format!("{path}: valor fora das opções permitidas"));
    }
}

fn check_object(schema: &Value, object: &Map<String, Value>, path: &str, errors: &mut Vec<String>) {
    let properties = schema.get("properties").and_then(Value::as_object);

    for name in schema.get("required").and_then(Value::as_array).into_iter().flatten() {
        let name = name.as_str().unwrap_or_default();
        if !object.contains_key(name) {
            errors.push(format!("{path}.{name}: campo obrigatório"));
        }
    }

    let closed = schema.get("additionalProperties") == Some(&Value::Bool(false));

    for (name, field) in object {
        match properties.and_then(|known| known.get(name)) {
            Some(field_schema) => check(field_schema, field, &format!("{path}.{name}"), errors),
            None if closed => errors.push(format!("{path}.{name}: campo não permitido")),
            None => {}
        }
    }
}

fn check_string(schema: &Value, text: &str, path: &str, errors: &mut Vec<String>) {
    let length = text.chars().count() as u64;

    if schema
        .get("minLength")
        .and_then(Value::as_u64)
        .is_some_and(|min| length < min)
    {
        errors.push(format!("{path}: texto curto demais"));
    }

    if schema
        .get("maxLength")
        .and_then(Value::as_u64)
        .is_some_and(|max| length > max)
    {
        errors.push(format!("{path}: texto longo demais"));
    }
}

fn check_number(schema: &Value, number: f64, path: &str, errors: &mut Vec<String>) {
    if schema
        .get("minimum")
        .and_then(Value::as_f64)
        .is_some_and(|min| number < min)
    {
        errors.push(format!("{path}: abaixo do mínimo"));
    }

    if schema
        .get("maximum")
        .and_then(Value::as_f64)
        .is_some_and(|max| number > max)
    {
        errors.push(format!("{path}: acima do máximo"));
    }
}

fn check_array(schema: &Value, items: &[Value], path: &str, errors: &mut Vec<String>) {
    if schema
        .get("maxItems")
        .and_then(Value::as_u64)
        .is_some_and(|max| items.len() as u64 > max)
    {
        errors.push(format!("{path}: itens demais"));
    }

    if let Some(item_schema) = schema.get("items") {
        for (index, item) in items.iter().enumerate() {
            check(item_schema, item, &format!("{path}[{index}]"), errors);
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::validate;

    fn schema() -> serde_json::Value {
        json!({
            "type": "object",
            "properties": {
                "title": { "type": "string", "minLength": 3, "maxLength": 10 },
                "priority": { "type": "string", "enum": ["low", "high"] },
                "limit": { "type": "integer", "minimum": 1, "maximum": 5 },
                "tags": { "type": "array", "items": { "type": "string" }, "maxItems": 2 }
            },
            "required": ["title"],
            "additionalProperties": false
        })
    }

    #[test]
    fn valid_arguments_pass() {
        assert!(
            validate(
                &schema(),
                &json!({ "title": "Deploy", "priority": "low", "limit": 2, "tags": ["a"] })
            )
            .is_ok()
        );
    }

    #[test]
    fn each_violation_is_reported() {
        let errors = validate(
            &schema(),
            &json!({ "priority": "urgent", "limit": 9, "tags": ["a", 2, "c"], "extra": true }),
        )
        .unwrap_err();

        let joined = errors.join(" | ");
        assert!(joined.contains("argumentos.title: campo obrigatório"));
        assert!(joined.contains("argumentos.priority: valor fora das opções"));
        assert!(joined.contains("argumentos.limit: acima do máximo"));
        assert!(joined.contains("argumentos.tags: itens demais"));
        assert!(joined.contains("argumentos.tags[1]: esperado string"));
        assert!(joined.contains("argumentos.extra: campo não permitido"));
    }

    #[test]
    fn a_wrong_root_type_is_rejected() {
        assert!(validate(&schema(), &json!("texto")).is_err());
        assert!(validate(&json!({ "type": "integer" }), &json!(1.5)).is_err());
    }
}
