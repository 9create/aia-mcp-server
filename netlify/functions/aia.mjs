// =====================================================================
//  Franklin AIA Builder — MCP server (Netlify Function)
//
//  Do darwaze (paths):
//   /mcp       -> Claude yahan baat karta hai (tool: create_app)
//   /download  -> Teacher yahan se .aia file download karti hai
//
//  Kuch bhi save nahi hota. Download link mein hi app ki details hoti hain,
//  aur link dabane par usi waqt .aia ban ke milti hai.
// =====================================================================
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { zipSync, strToU8 } from "fflate";
import { attendanceBlocks, attendanceDesign } from "../../lib/attendance.mjs";

// ---------- 1. .aia banane wala hissa (generate_aia.py ka JS version) ----------

// Version numbers asli FranklinAppAcademy.aia se liye gaye hain
const V = { ya: "239", lang: "40", form: "32", button: "8", label: "6", arrangement: "4", notifier: "7" };
const USER = "ai_franklinapp"; // .aia ke andar ka folder naam; import karne wale ka account kuch bhi ho, chalega

// 'Quiz App!' -> 'QuizApp'  (App Inventor sirf letters, numbers aur _ maanta hai)
function safeName(text) {
  let name = String(text).replace(/[^A-Za-z0-9_]/g, "");
  if (!name || !/^[A-Za-z]/.test(name)) name = "App" + name;
  return name.slice(0, 40);
}

function xmlEscape(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Screen1.scm — design: kaun sa component, kya text, kya colour
function makeDesign(appName, title, buttons) {
  let uuid = 1000;
  const children = [{
    $Name: "lblTitle", $Type: "Label", $Version: V.label, FontBold: "True", FontSize: "22",
    Text: title, TextAlignment: "1", TextColor: "&HFF1E40AF", Uuid: String(uuid),
  }];
  for (const b of buttons) {
    uuid += 1;
    children.push({
      $Name: b.name, $Type: "Button", $Version: V.button, BackgroundColor: "&HFFF97316",
      FontSize: "16.0", Width: "-2", Text: b.text, TextColor: "&HFFFFFFFF", Uuid: String(uuid),
    });
  }
  const form = {
    authURL: ["ai2.appinventor.mit.edu"], YaVersion: V.ya, Source: "Form",
    Properties: {
      $Name: "Screen1", $Type: "Form", $Version: V.form, AlignHorizontal: "3",
      AppName: appName, Scrollable: "True", Title: title, Uuid: "0",
      $Components: [
        { $Name: "VerticalArrangement1", $Type: "VerticalArrangement", $Version: V.arrangement,
          AlignHorizontal: "3", Width: "-2", Uuid: "999", $Components: children },
        { $Name: "Notifier1", $Type: "Notifier", $Version: V.notifier, Uuid: "998" },
      ],
    },
  };
  return "#|\n$JSON\n" + JSON.stringify(form) + "\n|#\n";
}

// Screen1.bky — logic: "button dabaya toh alert dikhao"
function makeBlocks(buttons) {
  const parts = buttons.map((b, i) =>
    `<block type="component_event" id="ev${i}" x="20" y="${20 + i * 120}">` +
    `<mutation xmlns="http://www.w3.org/1999/xhtml" component_type="Button" is_generic="false" instance_name="${b.name}" event_name="Click"></mutation>` +
    `<field name="COMPONENT_SELECTOR">${b.name}</field>` +
    `<statement name="DO"><block type="component_method" id="m${i}">` +
    `<mutation xmlns="http://www.w3.org/1999/xhtml" component_type="Notifier" method_name="ShowAlert" is_generic="false" instance_name="Notifier1"></mutation>` +
    `<field name="COMPONENT_SELECTOR">Notifier1</field>` +
    `<value name="ARG0"><block type="text" id="t${i}"><field name="TEXT">${xmlEscape(b.text + " dabaya!")}</field></block></value>` +
    `</block></statement></block>`
  );
  return `<xml xmlns="https://developers.google.com/blockly/xml">${parts.join("")}` +
    `<yacodeblocks xmlns="https://appinventor.mit.edu/ns/project/" ya-version="${V.ya}" language-version="${V.lang}"></yacodeblocks></xml>`;
}

// project.properties — app ka naam aur settings
function makeProperties(appName) {
  return [
    `main=appinventor.${USER}.${appName}.Screen1`, `name=${appName}`, `aname=${appName}`,
    "assets=../assets", "source=../src", "build=../build", "versioncode=1", "versionname=1.0",
    "useslocation=False", "sizing=Responsive", "showlistsasjson=True", "actionbar=True",
    "theme=AppTheme.Light.DarkActionBar", "color.primary=&HFF3F51B5",
    "color.primary.dark=&HFF303F9F", "color.accent=&HFFFF4081", "defaultfilescope=App", "",
  ].join("\n");
}

// INPUT: title + buttons   OUTPUT: { fileName, bytes }
export function buildAia(title, buttonTexts) {
  const appName = safeName(title);
  const used = new Set();
  const buttons = buttonTexts.map((text) => {
    let name = "btn" + safeName(text);
    while (used.has(name)) name += "_";
    used.add(name);
    return { text, name };
  });
  const folder = `src/appinventor/${USER}/${appName}/`;
  const bytes = zipSync({
    "youngandroidproject/project.properties": strToU8(makeProperties(appName)),
    [folder + "Screen1.scm"]: strToU8(makeDesign(appName, title, buttons)),
    [folder + "Screen1.bky"]: strToU8(makeBlocks(buttons)),
  });
  return { fileName: appName + ".aia", bytes };
}

// Attendance template: asli kaam karne wali app (naam, Present/Absent ginti, Report %, Reset)
export function buildAttendanceAia(title) {
  const appName = safeName(title);
  const folder = `src/appinventor/${USER}/${appName}/`;
  const bytes = zipSync({
    "youngandroidproject/project.properties": strToU8(makeProperties(appName)),
    [folder + "Screen1.scm"]: strToU8(attendanceDesign(appName, title, V.ya)),
    [folder + "Screen1.bky"]: strToU8(attendanceBlocks(V.ya, V.lang)),
  });
  return { fileName: appName + ".aia", bytes };
}

// ---------- 2. MCP hissa: Claude ke liye "menu card" ----------

function makeServer(origin) {
  const server = new McpServer({ name: "franklin-aia-builder", version: "0.2.0" });

  server.registerTool(
    "create_app",
    {
      title: "Create MIT App Inventor app",
      description:
        "Creates a new MIT App Inventor project (.aia file) for an Android app: a title and a list of buttons. " +
        "Use this when the user asks for an App Inventor app, an .aia file, or an Android app they will open in " +
        "MIT App Inventor (common with school teachers and students). " +
        "Current version: each button only shows an alert when tapped, as a starting point the user extends in " +
        "App Inventor's Blocks editor; say so to the user. " +
        "Returns a download link; the user imports the file in App Inventor via Projects > Import project (.aia).",
      inputSchema: {
        title: z.string().min(1).max(60).describe("App title shown at the top, e.g. 'Quiz App'"),
        buttons: z.array(z.string().min(1).max(40)).min(1).max(10)
          .describe("Button labels in order, e.g. ['Start', 'Score', 'Exit']"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ title, buttons }) => {
      const params = new URLSearchParams({ title });
      for (const b of buttons) params.append("b", b);
      const link = `${origin}/download?${params.toString()}`;
      return {
        content: [{
          type: "text",
          text: `App ready: "${title}" with ${buttons.length} buttons (${buttons.join(", ")}).\n` +
            `Download link: ${link}\n` +
            `Next step for the user: open App Inventor > Projects > Import project (.aia) and choose the downloaded file.`,
        }],
      };
    }
  );
  server.registerTool(
    "create_attendance_app",
    {
      title: "Create working attendance app (MIT App Inventor)",
      description:
        "Creates a ready, working MIT App Inventor attendance app (.aia). The teacher types a student's name, " +
        "taps Present or Absent, and the count is saved on the phone (TinyDB). Report shows that student's " +
        "Present, Absent and attendance percentage; Reset clears all data. All logic is already in the blocks. " +
        "Prefer this over create_app whenever the user wants an attendance app for App Inventor. " +
        "Returns a download link; the user imports it via Projects > Import project (.aia).",
      inputSchema: {
        title: z.string().min(1).max(60).default("Attendance App")
          .describe("App title, e.g. 'Class 8 Attendance'"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ title }) => {
      const link = `${origin}/download?${new URLSearchParams({ template: "attendance", title })}`;
      return {
        content: [{
          type: "text",
          text: `Working attendance app ready: "${title}".\n` +
            `Includes: name box, Present/Absent counts saved on the phone, Report with attendance %, Reset.\n` +
            `Download link: ${link}\n` +
            `Next step for the user: App Inventor > Projects > Import project (.aia), then test with the Companion app.`,
        }],
      };
    }
  );

  return server;
}

// ---------- 3. Netlify ka darwaza: request aayi, sahi jagah bhejo ----------

export default async (req) => {
  const url = new URL(req.url);

  // Teacher ne download link dabaya
  if (url.pathname === "/download" && url.searchParams.get("template") === "attendance") {
    const title = (url.searchParams.get("title") || "Attendance App").trim().slice(0, 60);
    const { fileName, bytes } = buildAttendanceAia(title);
    return new Response(bytes, {
      headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${fileName}"` },
    });
  }

  if (url.pathname === "/download") {
    const title = (url.searchParams.get("title") || "").trim().slice(0, 60);
    const buttons = url.searchParams.getAll("b").map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 10);
    if (!title || buttons.length === 0) {
      return new Response("Link adhoora hai: title aur kam se kam ek button chahiye.", { status: 400 });
    }
    const { fileName, bytes } = buildAia(title, buttons);
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  }

  // Claude baat kar raha hai (MCP)
  const server = makeServer(url.origin);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: har request apne aap mein poori
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(req);
};

export const config = { path: ["/mcp", "/download"] };
