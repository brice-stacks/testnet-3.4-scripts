// SIP-039 / SIP-035: secp256r1-verify no longer double-hashes input
// Deploys the same contract in both Clarity 4 and Clarity 5, then calls
// secp256r1-verify with a NIST P-256 test vector (raw signature, not double-hashed).
//
// Expected results:
//   - Clarity 4: returns FALSE (because it double-hashes, so raw NIST sig won't match)
//   - Clarity 5: returns TRUE  (because it uses the hash directly, matching NIST sig)

const {
  makeContractDeploy,
  ClarityVersion,
  PostConditionMode,
  getAddressFromPrivateKey,
  bufferCV,
  serializeCV,
} = require("@stacks/transactions");
const { STACKS_TESTNET } = require("@stacks/network");
const { PRIVATE_KEY, NETWORK, API_URL } = require("./config");
const { broadcast } = require("./broadcast");

const codeBody = `
(define-read-only (verify-sig
    (msg-hash (buff 32))
    (sig (buff 64))
    (pubkey (buff 33))
  )
  (secp256r1-verify msg-hash sig pubkey)
)
`;

// NIST P-256 test vector #4 (from clarity/src/vm/tests/crypto.rs)
// This is a raw NIST signature (r||s), NOT double-hashed.
const MSG_HASH = "c413c4908cd0bc6d8e32001aa103043b2cf5be7fcbd61a5cec9488c3a577ca57";
const SIGNATURE = "8524c5024e2d9a73bde8c72d9129f57873bbad0ed05215a372a84fdbc78f2e68" +
                  "d18c2caf3b1072f87064ec5e8953f51301cada03469c640244760328eb5a05cb";
const PUBKEY = "03a32e50be3dae2c8ba3f5e4bdae14cf7645420d425ead94036c22dd6c4fc59e00";

function hexArg(hex) {
  return serializeCV(bufferCV(Buffer.from(hex, "hex")));
}

async function callVerifySig(senderAddress, contractName) {
  const res = await fetch(
    `${API_URL}/v2/contracts/call-read/${senderAddress}/${contractName}/verify-sig`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: senderAddress,
        arguments: [hexArg(MSG_HASH), hexArg(SIGNATURE), hexArg(PUBKEY)],
      }),
    }
  );
  return await res.json();
}

async function main() {
  const senderAddress = getAddressFromPrivateKey(PRIVATE_KEY, STACKS_TESTNET);

  // Deploy Clarity 4 version
  const deploy4 = await makeContractDeploy({
    codeBody,
    contractName: "secp256r1-verify-c4",
    clarityVersion: ClarityVersion.Clarity4,
    senderKey: PRIVATE_KEY,
    network: NETWORK,
    fee: 50000,
    postConditionMode: PostConditionMode.Deny,
  });
  const result4 = await broadcast(deploy4, "Deploy secp256r1-verify (Clarity 4)");
  if (!result4.ok) return;

  // Deploy Clarity 5 version
  const deploy5 = await makeContractDeploy({
    codeBody,
    contractName: "secp256r1-verify-c5",
    clarityVersion: ClarityVersion.Clarity5,
    senderKey: PRIVATE_KEY,
    network: NETWORK,
    fee: 50000,
    postConditionMode: PostConditionMode.Deny,
  });
  const result5 = await broadcast(deploy5, "Deploy secp256r1-verify (Clarity 5)");
  if (!result5.ok) return;

  // Call both with the same NIST vector
  console.log("\n=== Calling verify-sig with raw NIST signature ===");

  const data4 = await callVerifySig(senderAddress, "secp256r1-verify-c4");
  const is4True = data4.result === "0x03";
  console.log(`  Clarity 4: ${data4.result} (${is4True ? "true" : "false"}) -- expected false (double-hashes)`);

  const data5 = await callVerifySig(senderAddress, "secp256r1-verify-c5");
  const is5True = data5.result === "0x03";
  console.log(`  Clarity 5: ${data5.result} (${is5True ? "true" : "false"}) -- expected true (no double-hash)`);

  if (!is4True && is5True) {
    console.log("\n  SUCCESS: Clarity 4 double-hashes (NIST sig fails), Clarity 5 does not (NIST sig passes)");
  } else {
    console.log("\n  UNEXPECTED results -- investigate");
  }
}

main().catch(console.error);
