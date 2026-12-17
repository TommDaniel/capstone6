use async_trait::async_trait;
use serde_json::{Value, json};

use super::{Tool, ToolContext, ToolError};

/// Arithmetic without `eval`: a tiny recursive-descent parser over numbers, `+ - * / % ^` and
/// parentheses. Nothing else is accepted, so the model cannot run code through it.
pub struct Calculator;

const MAX_EXPRESSION_CHARS: usize = 200;
const MAX_DEPTH: usize = 32;

#[async_trait]
impl Tool for Calculator {
    fn name(&self) -> &'static str {
        "calculator"
    }

    fn description(&self) -> &'static str {
        "Calcula expressões aritméticas com + - * / % ^ e parênteses. Use para qualquer conta."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "expression": {
                    "type": "string",
                    "description": "Expressão aritmética, ex.: (12*7)+3",
                    "minLength": 1,
                    "maxLength": MAX_EXPRESSION_CHARS
                }
            },
            "required": ["expression"],
            "additionalProperties": false
        })
    }

    async fn execute(&self, arguments: &Value, _context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let expression = arguments["expression"].as_str().unwrap_or_default();
        let result = evaluate(expression)?;

        Ok(json!({ "expression": expression, "result": result }))
    }
}

pub fn evaluate(expression: &str) -> Result<f64, ToolError> {
    let tokens = tokenize(expression)?;
    let mut parser = Parser {
        tokens,
        position: 0,
        depth: 0,
    };

    let value = parser.expression()?;

    if parser.position != parser.tokens.len() {
        return Err(ToolError::new("expressão inválida: sobrou texto depois do fim"));
    }

    if !value.is_finite() {
        return Err(ToolError::new("o resultado não é um número finito"));
    }

    Ok((value * 1e10).round() / 1e10)
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Token {
    Number(f64),
    Op(char),
    Open,
    Close,
}

fn tokenize(expression: &str) -> Result<Vec<Token>, ToolError> {
    let chars: Vec<char> = expression.chars().filter(|c| !c.is_whitespace()).collect();
    let mut tokens = Vec::new();
    let mut index = 0;

    while index < chars.len() {
        let (token, next) = read_token(&chars, index)?;
        tokens.push(token);
        index = next;
    }

    Ok(tokens)
}

fn read_token(chars: &[char], index: usize) -> Result<(Token, usize), ToolError> {
    match chars[index] {
        '(' => Ok((Token::Open, index + 1)),
        ')' => Ok((Token::Close, index + 1)),
        op @ ('+' | '-' | '*' | '/' | '%' | '^') => Ok((Token::Op(op), index + 1)),
        c if c.is_ascii_digit() || c == '.' || c == ',' => read_number(chars, index),
        other => Err(ToolError::new(format!("caractere não permitido: '{other}'"))),
    }
}

fn read_number(chars: &[char], start: usize) -> Result<(Token, usize), ToolError> {
    let end = chars[start..]
        .iter()
        .position(|c| !(c.is_ascii_digit() || *c == '.' || *c == ','))
        .map_or(chars.len(), |offset| start + offset);

    let text: String = chars[start..end]
        .iter()
        .map(|c| if *c == ',' { '.' } else { *c })
        .collect();

    text.parse::<f64>()
        .map(|number| (Token::Number(number), end))
        .map_err(|_| ToolError::new(format!("número inválido: {text}")))
}

struct Parser {
    tokens: Vec<Token>,
    position: usize,
    depth: usize,
}

impl Parser {
    /// expression := term (('+' | '-') term)*
    fn expression(&mut self) -> Result<f64, ToolError> {
        let mut value = self.term()?;

        while let Some(op @ ('+' | '-')) = self.peek_op() {
            self.position += 1;
            let right = self.term()?;
            value = if op == '+' { value + right } else { value - right };
        }

        Ok(value)
    }

    /// term := power (('*' | '/' | '%') power)*
    fn term(&mut self) -> Result<f64, ToolError> {
        let mut value = self.power()?;

        while let Some(op @ ('*' | '/' | '%')) = self.peek_op() {
            self.position += 1;
            let right = self.power()?;
            value = apply_product(op, value, right)?;
        }

        Ok(value)
    }

    /// power := unary ('^' power)?   (right associative)
    fn power(&mut self) -> Result<f64, ToolError> {
        let base = self.unary()?;

        if self.peek_op() != Some('^') {
            return Ok(base);
        }

        self.position += 1;
        let exponent = self.power()?;

        Ok(base.powf(exponent))
    }

    /// unary := ('-' | '+') unary | primary
    fn unary(&mut self) -> Result<f64, ToolError> {
        match self.peek_op() {
            Some('-') => {
                self.position += 1;
                Ok(-self.unary()?)
            }
            Some('+') => {
                self.position += 1;
                self.unary()
            }
            _ => self.primary(),
        }
    }

    /// primary := number | '(' expression ')'
    fn primary(&mut self) -> Result<f64, ToolError> {
        let token = self.tokens.get(self.position).copied();
        self.position += 1;

        match token {
            Some(Token::Number(number)) => Ok(number),
            Some(Token::Open) => self.group(),
            _ => Err(ToolError::new("expressão incompleta ou mal formada")),
        }
    }

    fn group(&mut self) -> Result<f64, ToolError> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(ToolError::new("parênteses aninhados demais"));
        }

        let value = self.expression()?;

        if self.tokens.get(self.position) != Some(&Token::Close) {
            return Err(ToolError::new("falta fechar um parêntese"));
        }

        self.position += 1;
        self.depth -= 1;

        Ok(value)
    }

    fn peek_op(&self) -> Option<char> {
        match self.tokens.get(self.position) {
            Some(Token::Op(op)) => Some(*op),
            _ => None,
        }
    }
}

fn apply_product(op: char, left: f64, right: f64) -> Result<f64, ToolError> {
    if op != '*' && right == 0.0 {
        return Err(ToolError::new("divisão por zero"));
    }

    Ok(match op {
        '*' => left * right,
        '/' => left / right,
        _ => left % right,
    })
}

#[cfg(test)]
mod tests {
    use super::evaluate;

    #[test]
    fn it_respects_precedence_and_parentheses() {
        assert_eq!(evaluate("(12*7)+3").unwrap(), 87.0);
        assert_eq!(evaluate("2+3*4").unwrap(), 14.0);
        assert_eq!(evaluate("(2+3)*4").unwrap(), 20.0);
        assert_eq!(evaluate("2^3^2").unwrap(), 512.0);
        assert_eq!(evaluate("-3 + 10 % 4").unwrap(), -1.0);
        assert_eq!(evaluate("1,5 * 2").unwrap(), 3.0);
    }

    #[test]
    fn decimals_are_rounded_for_display() {
        assert_eq!(evaluate("0.1+0.2").unwrap(), 0.3);
    }

    #[test]
    fn it_rejects_anything_that_is_not_arithmetic() {
        for expression in ["system('rm -rf /')", "2 +", "(1+2", "1)", "abc", "", "1..2"] {
            assert!(evaluate(expression).is_err(), "{expression} was accepted");
        }
    }

    #[test]
    fn it_rejects_division_by_zero() {
        assert!(evaluate("1/0").is_err());
        assert!(evaluate("5%0").is_err());
    }

    #[test]
    fn it_limits_nesting() {
        let deep = format!("{}1{}", "(".repeat(40), ")".repeat(40));

        assert!(evaluate(&deep).is_err());
    }
}
