// =====================================================================
//  Attendance template — asli kaam karne wali App Inventor app
//
//  Teacher student ka naam likhti hai, Present/Absent dabati hai.
//  Ginti phone mein (TinyDB) save hoti hai, app band karne ke baad bhi.
//  Report: us student ke Present, Absent aur attendance %.
//  Reset: saara data saaf.
// =====================================================================

// ---------- Blocks banane ke chhote helper (har ek ek "lego piece" hai) ----------
let n = 0;
const id = () => "b" + (n++);
const M = 'xmlns="http://www.w3.org/1999/xhtml"';
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const text = (s) => `<block type="text" id="${id()}"><field name="TEXT">${esc(s)}</field></block>`;
const num = (v) => `<block type="math_number" id="${id()}"><field name="NUM">${v}</field></block>`;

const get = (type, comp, prop) =>
  `<block type="component_set_get" id="${id()}"><mutation ${M} component_type="${type}" set_or_get="get" property_name="${prop}" is_generic="false" instance_name="${comp}"></mutation>` +
  `<field name="COMPONENT_SELECTOR">${comp}</field><field name="PROP">${prop}</field></block>`;

const set = (type, comp, prop, value, next = "") =>
  `<block type="component_set_get" id="${id()}"><mutation ${M} component_type="${type}" set_or_get="set" property_name="${prop}" is_generic="false" instance_name="${comp}"></mutation>` +
  `<field name="COMPONENT_SELECTOR">${comp}</field><field name="PROP">${prop}</field><value name="VALUE">${value}</value>${nextOf(next)}</block>`;

const call = (type, comp, method, args = [], next = "") =>
  `<block type="component_method" id="${id()}"><mutation ${M} component_type="${type}" method_name="${method}" is_generic="false" instance_name="${comp}"></mutation>` +
  `<field name="COMPONENT_SELECTOR">${comp}</field>` +
  args.map((a, i) => `<value name="ARG${i}">${a}</value>`).join("") + `${nextOf(next)}</block>`;

const join = (...parts) =>
  `<block type="text_join" id="${id()}"><mutation ${M} items="${parts.length}"></mutation>` +
  parts.map((p, i) => `<value name="ADD${i}">${p}</value>`).join("") + `</block>`;

const add = (a, b) =>
  `<block type="math_add" id="${id()}"><mutation ${M} items="2"></mutation><value name="NUM0">${a}</value><value name="NUM1">${b}</value></block>`;
const multiply = (a, b) =>
  `<block type="math_multiply" id="${id()}"><mutation ${M} items="2"></mutation><value name="NUM0">${a}</value><value name="NUM1">${b}</value></block>`;
const divide = (a, b) =>
  `<block type="math_division" id="${id()}"><value name="A">${a}</value><value name="B">${b}</value></block>`;
const round = (a) =>
  `<block type="math_round" id="${id()}"><field name="OP">ROUND</field><value name="NUM">${a}</value></block>`;
const equals = (a, b) =>
  `<block type="logic_compare" id="${id()}"><field name="OP">EQ</field><value name="A">${a}</value><value name="B">${b}</value></block>`;
const isEmpty = (a) => `<block type="text_isEmpty" id="${id()}"><value name="VALUE">${a}</value></block>`;

const ifElse = (cond, thenDo, elseDo) =>
  `<block type="controls_if" id="${id()}"><mutation ${M} else="1"></mutation>` +
  `<value name="IF0">${cond}</value><statement name="DO0">${thenDo}</statement><statement name="ELSE">${elseDo}</statement></block>`;

const nextOf = (next) => (next ? `<next>${next}</next>` : "");

const onClick = (btn, body, y) =>
  `<block type="component_event" id="${id()}" x="20" y="${y}"><mutation ${M} component_type="Button" is_generic="false" instance_name="${btn}" event_name="Click"></mutation>` +
  `<field name="COMPONENT_SELECTOR">${btn}</field><statement name="DO">${body}</statement></block>`;

// ---------- Attendance ka logic ----------
const name = () => get("TextBox", "txtName", "Text");
const tagP = () => join(name(), text("_P"));
const tagA = () => join(name(), text("_A"));
const countP = () => call("TinyDB", "TinyDB1", "GetValue", [tagP(), num(0)]);
const countA = () => call("TinyDB", "TinyDB1", "GetValue", [tagA(), num(0)]);
const alert = (msg) => call("Notifier", "Notifier1", "ShowAlert", [text(msg)]);
const status = (value) => set("Label", "lblStatus", "Text", value);

// Present ya Absent: naam khaali ho toh alert, warna ginti +1 karke save
function markBlock(btn, tag, count, word, y) {
  const body = ifElse(
    isEmpty(name()),
    alert("Pehle student ka naam likho"),
    call("TinyDB", "TinyDB1", "StoreValue", [tag(), add(count(), num(1))],
      status(join(name(), text(` : ${word} (total `), count(), text(")"))))
  );
  return onClick(btn, body, y);
}

function reportBlock(y) {
  const total = () => add(countP(), countA());
  const body = ifElse(
    isEmpty(name()),
    alert("Report ke liye student ka naam likho"),
    ifElse(
      equals(total(), num(0)),
      status(join(name(), text(" : abhi tak koi attendance nahi"))),
      status(join(
        name(),
        text("\nPresent: "), countP(),
        text("\nAbsent: "), countA(),
        text("\nAttendance: "), round(multiply(divide(countP(), total()), num(100))), text("%")
      ))
    )
  );
  return onClick("btnReport", body, y);
}

function resetBlock(y) {
  const body = call("TinyDB", "TinyDB1", "ClearAll", [],
    status(text("Sab attendance data saaf ho gaya")));
  return onClick("btnReset", body, y);
}

export function attendanceBlocks(ya, lang) {
  n = 0;
  return `<xml xmlns="https://developers.google.com/blockly/xml">` +
    markBlock("btnPresent", tagP, countP, "Present", 20) +
    markBlock("btnAbsent", tagA, countA, "Absent", 260) +
    reportBlock(500) +
    resetBlock(820) +
    `<yacodeblocks xmlns="https://appinventor.mit.edu/ns/project/" ya-version="${ya}" language-version="${lang}"></yacodeblocks></xml>`;
}

// ---------- Design: kaun sa component kahan ----------
export function attendanceDesign(appName, title, ya) {
  const btn = (name, label, color, uuid) => ({
    $Name: name, $Type: "Button", $Version: "8", BackgroundColor: color, FontSize: "16.0",
    Width: "-2", Text: label, TextColor: "&HFFFFFFFF", Uuid: uuid,
  });
  const children = [
    { $Name: "lblTitle", $Type: "Label", $Version: "6", FontBold: "True", FontSize: "22",
      Text: title, TextAlignment: "1", TextColor: "&HFF1E40AF", Uuid: "1001" },
    { $Name: "txtName", $Type: "TextBox", $Version: "6", Width: "-2",
      Hint: "Student ka naam likho", Uuid: "1002" },
    btn("btnPresent", "Present", "&HFF16A34A", "1003"),
    btn("btnAbsent", "Absent", "&HFFDC2626", "1004"),
    btn("btnReport", "Report", "&HFF1E40AF", "1005"),
    btn("btnReset", "Reset (sab data saaf)", "&HFF6B7280", "1006"),
    { $Name: "lblStatus", $Type: "Label", $Version: "6", FontSize: "18", Width: "-2",
      Text: "Naam likho aur Present ya Absent dabao", TextAlignment: "1", Uuid: "1007" },
  ];
  const form = {
    authURL: ["ai2.appinventor.mit.edu"], YaVersion: ya, Source: "Form",
    Properties: {
      $Name: "Screen1", $Type: "Form", $Version: "32", AlignHorizontal: "3",
      AppName: appName, Scrollable: "True", Title: title, Uuid: "0",
      $Components: [
        { $Name: "VerticalArrangement1", $Type: "VerticalArrangement", $Version: "4",
          AlignHorizontal: "3", Width: "-2", Uuid: "999", $Components: children },
        { $Name: "TinyDB1", $Type: "TinyDB", $Version: "2", Namespace: "Attendance", Uuid: "997" },
        { $Name: "Notifier1", $Type: "Notifier", $Version: "7", Uuid: "998" },
      ],
    },
  };
  return "#|\n$JSON\n" + JSON.stringify(form) + "\n|#\n";
}
