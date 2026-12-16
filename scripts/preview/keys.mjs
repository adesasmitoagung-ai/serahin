import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pub = { ...publicKey.export({ format: "jwk" }), kid: "preview", alg: "ES256", use: "sig" };
const priv = { ...privateKey.export({ format: "jwk" }), kid: "preview", alg: "ES256" };
const dir = process.argv[2];
writeFileSync(`${dir}/jwk.pub.json`, JSON.stringify(pub));
writeFileSync(`${dir}/jwk.priv.json`, JSON.stringify(priv));
