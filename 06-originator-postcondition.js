// SIP-040: Originator post-condition mode (0x03)
// Tests three scenarios:
//   1. Origin sends STX covered by post-condition -> success
//   2. Origin sends more STX than post-condition allows -> abort_by_post_condition
//   3. Contract sends STX with no tx-level post-condition covering it -> success
//      (Originator mode only restricts the origin account, not contracts)

const {
  makeContractDeploy,
  makeContractCall,
  ClarityVersion,
  PostConditionMode,
  Pc,
  getAddressFromPrivateKey,
  uintCV,
  principalCV,
} = require("@stacks/transactions");
const { STACKS_TESTNET } = require("@stacks/network");
const { PRIVATE_KEY, NETWORK } = require("./config");
const { broadcast } = require("./broadcast");

const codeBody = `
;; Transfers STX from tx-sender to a recipient
(define-public (transfer-from-sender (amount uint) (to principal))
  (stx-transfer? amount tx-sender to)
)

;; Transfers STX from the contract to a recipient using as-contract?
;; with-stx allowance permits the contract to send up to the specified amount
(define-public (transfer-from-contract (amount uint) (to principal))
  (as-contract? ((with-stx amount))
    (unwrap-panic (stx-transfer? amount tx-sender to))
  )
)

;; Deposits STX from tx-sender into the contract, then contract forwards it
(define-public (deposit-and-forward (amount uint) (to principal))
  (begin
    (try! (stx-transfer? amount tx-sender current-contract))
    (try! (as-contract? ((with-stx amount))
      (unwrap-panic (stx-transfer? amount tx-sender to))
    ))
    (ok true)
  )
)
`;

async function main() {
  const senderAddress = getAddressFromPrivateKey(PRIVATE_KEY, STACKS_TESTNET);

  // Deploy
  const deployTx = await makeContractDeploy({
    codeBody,
    contractName: "originator-pc-test",
    clarityVersion: ClarityVersion.Clarity5,
    senderKey: PRIVATE_KEY,
    network: NETWORK,
    fee: 50000,
    postConditionMode: PostConditionMode.Deny,
  });
  const deployResult = await broadcast(deployTx, "Deploy originator-pc-test");
  // Continue even if deploy fails (contract may already exist)

  const contractId = `${senderAddress}.originator-pc-test`;
  const contractPrincipal = principalCV(contractId);

  // Test 1: Origin sends 5000 uSTX to the contract, covered by post-condition -> success
  // This also funds the contract for Test 3.
  console.log("\n=== Test 1: Origin send covered by post-condition (expect success) ===");
  const tx1 = await makeContractCall({
    contractAddress: senderAddress,
    contractName: "originator-pc-test",
    functionName: "transfer-from-sender",
    functionArgs: [uintCV(5000), contractPrincipal],
    senderKey: PRIVATE_KEY,
    network: NETWORK,
    fee: 50000,
    postConditionMode: PostConditionMode.Originator,
    postConditions: [
      Pc.principal(senderAddress).willSendEq(5000).ustx(),
    ],
  });
  await broadcast(tx1, "Test 1: origin sends 5000 to contract with pc=5000");

  // Test 2: Origin sends 2000 uSTX, post-condition says exactly 1000 -> should abort
  console.log("\n=== Test 2: Origin sends more than post-condition allows (expect abort) ===");
  const tx2 = await makeContractCall({
    contractAddress: senderAddress,
    contractName: "originator-pc-test",
    functionName: "transfer-from-sender",
    functionArgs: [uintCV(2000), contractPrincipal],
    senderKey: PRIVATE_KEY,
    network: NETWORK,
    fee: 50000,
    postConditionMode: PostConditionMode.Originator,
    postConditions: [
      Pc.principal(senderAddress).willSendEq(1000).ustx(),
    ],
  });
  await broadcast(tx2, "Test 2: origin sends 2000 with pc=1000");

  // Test 3: Contract sends 3000 uSTX back to origin. No tx-level post-condition
  // covers the contract's spend. In Deny mode this would fail, but Originator
  // mode only restricts the origin account -- contract transfers are allowed.
  console.log("\n=== Test 3: Contract sends STX with no covering tx pc (expect success) ===");
  const tx3 = await makeContractCall({
    contractAddress: senderAddress,
    contractName: "originator-pc-test",
    functionName: "transfer-from-contract",
    functionArgs: [uintCV(3000), principalCV(senderAddress)],
    senderKey: PRIVATE_KEY,
    network: NETWORK,
    fee: 50000,
    postConditionMode: PostConditionMode.Originator,
    postConditions: [],
  });
  await broadcast(tx3, "Test 3: contract sends 3000 (no tx pc, Originator allows)");
}

main().catch(console.error);
