const { API_URL } = require("./config");

async function broadcast(tx, label) {
  console.log(`\nBroadcasting: ${label}`);
  const txid = tx.txid();
  console.log(`  txid: 0x${txid}`);

  const serialized = tx.serialize();
  const body =
    typeof serialized === "string"
      ? Buffer.from(serialized, "hex")
      : Buffer.from(serialized);

  const res = await fetch(`${API_URL}/v2/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body,
  });

  const text = await res.text();
  if (!res.ok) {
    console.error(`  FAILED to broadcast (${res.status}): ${text}`);
    return { ok: false, status: res.status, body: text };
  }

  console.log(`  Broadcast OK. Waiting for confirmation...`);
  return await waitForTx(txid, label);
}

async function waitForTx(txid, label, timeoutMs = 180000, intervalMs = 5000) {
  const url = `${API_URL}/extended/v1/tx/0x${txid}`;
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    await sleep(intervalMs);
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      if (data.tx_status === "success") {
        console.log(`  CONFIRMED (success) in block ${data.block_height}`);
        console.log(`  ${url}`);
        return { ok: true, txid, status: "success", data };
      }
      if (data.tx_status === "abort_by_response" || data.tx_status === "abort_by_post_condition") {
        console.error(`  CONFIRMED (${data.tx_status}) in block ${data.block_height}`);
        if (data.tx_result) console.error(`  Result: ${data.tx_result.repr}`);
        console.error(`  ${url}`);
        return { ok: false, txid, status: data.tx_status, data };
      }
      // still pending
      const elapsed = Math.round((Date.now() - start) / 1000);
      process.stdout.write(`  ... pending (${elapsed}s)\r`);
    } catch (e) {
      // network error, retry
    }
  }

  console.error(`  TIMEOUT after ${timeoutMs / 1000}s waiting for 0x${txid}`);
  console.error(`  Check manually: ${url}`);
  return { ok: false, txid, status: "timeout" };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = { broadcast, waitForTx };
