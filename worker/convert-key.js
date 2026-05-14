const fs = require("fs");
const crypto = require("crypto");

const inputFile = process.argv[2] || "./private-key.pem";
const outputFile = inputFile.replace(/\.pem$/, "-pkcs8.pem");

const pkcs1 = fs.readFileSync(inputFile, "utf-8");
const privateKey = crypto.createPrivateKey(pkcs1);

const pkcs8 = privateKey.export({ type: "pkcs8", format: "pem" });
fs.writeFileSync(outputFile, pkcs8);
console.log(`Converted to PKCS#8 and saved to ${outputFile}`);
