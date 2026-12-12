import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/server/validators/cf-worker";
const root = path.resolve("plugins/3ctrix-atlas");
for (const name of ["plugin", "mcp"]) {
  const document = JSON.parse(
    await fs.readFile(path.join(root, name + ".json"), "utf8"),
  );
  const response = await fetch(
    `https://agent-plugins.org/schemas/1.0.0/${name}.schema.json`,
    { signal: AbortSignal.timeout(20000) },
  );
  if (!response.ok) throw Error(`Cannot fetch ${name} schema`);
  const schema = await response.json();
  // OpenAI documents this submission extension, but the portable v1.0 schema
  // currently forbids all extra server fields. Validate its exact no-auth shape
  // in addition to the portable schema; do not strip required submission data.
  if (name === "mcp")
    schema.$defs.streamableHttpServer.properties.extensions = {
      type: "object",
      additionalProperties: false,
      required: ["com.openai"],
      properties: {
        "com.openai": {
          type: "object",
          additionalProperties: false,
          required: ["auth"],
          properties: {
            auth: {
              type: "object",
              additionalProperties: false,
              required: ["type"],
              properties: { type: { const: "none" } },
            },
          },
        },
      },
    };
  const validate = new CfWorkerJsonSchemaValidator().getValidator(schema),
    result = validate(document);
  if (!result.valid)
    throw Error(`Invalid ${name} manifest: ${result.errorMessage}`);
}
const output = path.resolve(process.argv[2] || "/tmp/3ctrix-atlas-plugin.zip");
await fs.mkdir(path.dirname(output), { recursive: true });
execFileSync("python", [
  "-c",
  `import sys,zipfile,pathlib
root=pathlib.Path(sys.argv[1])
files=['plugin.json','mcp.json','README.md','skills/find-events/SKILL.md','assets/logo.svg']
with zipfile.ZipFile(sys.argv[2],'w',compression=zipfile.ZIP_DEFLATED) as out:
 for name in files: out.write(root/name,name)
`,
  root,
  output,
]);
console.log(
  JSON.stringify({
    output,
    bytes: (await fs.stat(output)).size,
    validation: "Agent Plugins v1.0 plus documented OpenAI no-auth extension",
    publicDirectoryStatus: "not submitted",
  }),
);
