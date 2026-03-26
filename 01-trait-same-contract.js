// SIP-039: Allow trait use in same contract (issue #6831)
// Deploys a Clarity 5 contract that defines a trait and uses it in the same contract.
// Prior to epoch 3.4 this would fail with NoSuchContract.

const {
  makeContractDeploy,
  ClarityVersion,
  PostConditionMode,
} = require("@stacks/transactions");
const { PRIVATE_KEY, NETWORK } = require("./config");
const { broadcast } = require("./broadcast");

const codeBody = `
;; Define a trait in this contract
(define-trait greeter-trait (
  (greet () (response (string-ascii 32) uint))
))

;; Implement the trait
(define-public (greet)
  (ok "hello from same contract")
)

;; Use the trait from the same contract - this was not allowed before Clarity 5
(define-public (call-greeter (g <greeter-trait>))
  (contract-call? g greet)
)
`;

async function main() {
  const tx = await makeContractDeploy({
    codeBody,
    contractName: "trait-same-contract-v3",
    clarityVersion: ClarityVersion.Clarity5,
    senderKey: PRIVATE_KEY,
    network: NETWORK,
    fee: 50000,
    postConditionMode: PostConditionMode.Deny,
  });
  await broadcast(tx, "SIP-039: trait use in same contract");
}

main().catch(console.error);
