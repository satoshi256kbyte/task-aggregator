import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { hostOriginGuard, isAllowedHost, isAllowedOrigin } from "../../src/server/guard";
import { Hono } from "hono";

const port = fc.integer({ min: 1, max: 65535 });
const allowedName = fc.constantFrom("127.0.0.1", "localhost", "LOCALHOST", "LocalHost");

test.prop([allowedName, port])("許可リストのホスト名は、どのポート番号でも通る", (name, p) => {
  expect(isAllowedHost(`${name}:${String(p)}`)).toBe(true);
  expect(isAllowedHost(name)).toBe(true);
  expect(isAllowedOrigin(`http://${name.toLowerCase()}:${String(p)}`)).toBe(true);
});

const otherHost = fc
  .oneof(
    fc.domain(),
    fc.ipV4(),
    fc.string({ minLength: 1, maxLength: 30 }),
    allowedName.chain((name) =>
      fc.constantFrom(`${name}.evil.example`, `evil${name}`, `${name}@evil.example`, `${name} x`),
    ),
  )
  .filter((host) => !["127.0.0.1", "localhost"].includes(host.toLowerCase()));

test.prop([otherHost, fc.option(port, { nil: undefined })])(
  "許可リストにない Host は、すべて断られる",
  (host, p) => {
    expect(isAllowedHost(p === undefined ? host : `${host}:${String(p)}`)).toBe(false);
  },
);

test.prop([otherHost, fc.constantFrom("http", "https"), fc.option(port, { nil: undefined })])(
  "許可リストにない Origin は、すべて断られる",
  (host, scheme, p) => {
    const origin = `${scheme}://${host}${p === undefined ? "" : `:${String(p)}`}`;
    expect(isAllowedOrigin(origin)).toBe(false);
  },
);

test.prop([fc.string({ maxLength: 40 })])(
  "どんな文字列の Origin も、http の許可リストのホスト以外は断られる",
  (origin) => {
    const parsed = URL.canParse(origin) ? new URL(origin) : null;
    const expected =
      parsed !== null &&
      parsed.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(parsed.hostname.toLowerCase());
    expect(isAllowedOrigin(origin)).toBe(expected);
  },
);

test.prop([otherHost])(
  "ガードを通すと、許可リストにない Host の要求は、ルートに届かない",
  async (host) => {
    let reached = false;
    const app = new Hono();
    app.use("*", hostOriginGuard);
    app.all("*", (c) => {
      reached = true;
      return c.text("ok");
    });
    const res = await app.request("http://127.0.0.1:8080/x", { headers: { host } });
    expect(res.status).toBe(403);
    expect(reached).toBe(false);
  },
);
