use crate::types::HTMLElement;
use scraper::Html;
use std::rc::Rc;
use sxd_document::dom::{ChildOfElement, Element};
use sxd_document::Package;
use sxd_xpath::evaluate_xpath;
use sxd_xpath::nodeset::Node;

pub fn select_first_by_css(document: &Rc<Html>, query: String) -> Option<HTMLElement> {
    let selector = scraper::Selector::parse(&query).ok()?;

    return document
        .select(&selector)
        .next()
        .map(|element| HTMLElement::from_ref(document, element));
}

/// HTML void elements, which have no closing tag in HTML serialisation.
const VOID_ELEMENTS: [&str; 14] = [
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

fn escape_text(text: &str, out: &mut String) {
    for ch in text.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(ch),
        }
    }
}

fn escape_attribute(value: &str, out: &mut String) {
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            _ => out.push(ch),
        }
    }
}

fn serialize_child(child: ChildOfElement, out: &mut String) {
    match child {
        ChildOfElement::Element(element) => serialize_element(element, out),
        ChildOfElement::Text(text) => escape_text(text.text(), out),
        // Comments and processing instructions have no HTML representation
        // here; dropping them keeps the output parseable as HTML.
        ChildOfElement::Comment(_) | ChildOfElement::ProcessingInstruction(_) => {}
    }
}

/// Serialises one sxd element (and its descendants) as HTML.
///
/// `sxd-document` only offers `writer::format_document`, which serialises a
/// whole document as XML, so element results are serialised by hand. Tag and
/// attribute names use the local part of the qualified name, which is what
/// `sxd_html` produces for ordinary HTML.
fn serialize_element(element: Element, out: &mut String) {
    let name = element.name().local_part();

    out.push('<');
    out.push_str(name);

    for attribute in element.attributes() {
        out.push(' ');
        out.push_str(attribute.name().local_part());
        out.push_str("=\"");
        escape_attribute(attribute.value(), out);
        out.push('"');
    }

    if VOID_ELEMENTS.contains(&name) {
        out.push('>');
        return;
    }

    out.push('>');

    for child in element.children() {
        serialize_child(child, out);
    }

    out.push_str("</");
    out.push_str(name);
    out.push('>');
}

/// Converts one XPath result node to the `outerHTML` of the returned
/// `HTMLElement`.
///
/// Element nodes previously used `node.string_value()`, which is only the
/// concatenated text of the element, so `outerHTML` was just text and
/// `tagName` / `id` / `attributes` / `innerHTML` were wrong or broken for
/// every XPath result. Element nodes now carry real serialised HTML; text
/// nodes carry their (escaped) text, and any other node type keeps the
/// previous `string_value()` fallback.
fn xpath_node_to_html(node: Node) -> String {
    match node {
        Node::Element(element) => {
            let mut out = String::new();
            serialize_element(element, &mut out);
            out
        }
        Node::Text(text) => {
            let mut out = String::new();
            escape_text(text.text(), &mut out);
            out
        }
        _ => node.string_value(),
    }
}

pub fn select_first_by_xpath(document_xpath: &Package, query: String) -> Option<HTMLElement> {
    let document = document_xpath.as_document();
    let result = evaluate_xpath(&document, &query).ok()?;

    if let sxd_xpath::Value::Nodeset(nodeset) = result {
        return nodeset
            .document_order_first()
            .map(|node| HTMLElement::from_html(xpath_node_to_html(node)));
    }

    return None;
}

pub fn select_many_by_css(
    document: &Rc<Html>,
    query: String,
    limit: Option<i32>,
) -> Vec<HTMLElement> {
    let selector = match scraper::Selector::parse(&query) {
        Ok(sel) => sel,
        Err(_) => return vec![],
    };

    let selection = document.select(&selector);

    let iter = selection.map(|element| HTMLElement::from_ref(document, element));

    if let Some(l) = limit {
        if l > 0 {
            return iter.take(l as usize).collect();
        }
    }

    return iter.collect();
}

pub fn select_many_by_xpath(
    package: &Package,
    query: String,
    limit: Option<i32>,
) -> Vec<HTMLElement> {
    let document = package.as_document();

    let result = match evaluate_xpath(&document, &query) {
        Ok(res) => res,
        Err(_) => return vec![],
    };

    if let sxd_xpath::Value::Nodeset(nodeset) = result {
        let nodes = nodeset.document_order();

        let iter = nodes
            .into_iter()
            .map(|node| HTMLElement::from_html(xpath_node_to_html(node)));

        if let Some(l) = limit {
            if l > 0 {
                return iter.take(l as usize).collect();
            }
        }

        return iter.collect();
    }

    return vec![];
}
