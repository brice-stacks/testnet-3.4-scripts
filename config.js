const { STACKS_TESTNET } = require("@stacks/network");

const PRIVATE_KEY = process.env.STX_PRIVATE_KEY;
if (!PRIVATE_KEY) {
  console.error("Error: STX_PRIVATE_KEY environment variable is required.");
  console.error("Export a testnet private key: export STX_PRIVATE_KEY=<hex>");
  process.exit(1);
}

const NETWORK = STACKS_TESTNET;
const API_URL = process.env.STX_API_URL || "https://api.testnet.hiro.so";

module.exports = { PRIVATE_KEY, NETWORK, API_URL };
