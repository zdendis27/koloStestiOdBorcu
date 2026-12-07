const crypto = require('crypto');

// In-memory storage: transaction_id -> transaction object
// Note: everything is lost when the server restarts
const transactions = new Map();

// Create a new PENDING transaction from the data sent by Kolo štěstí
function createTransaction(data) {
  const transactionId = 'tx_' + crypto.randomUUID().slice(0, 8);

  const transaction = {
    ...data,
    transaction_id: transactionId,
    status: 'PENDING',
    created_at: new Date().toISOString(),
  };

  transactions.set(transactionId, transaction);
  return transaction;
}

// Return the transaction, or undefined if it does not exist
function getTransaction(id) {
  return transactions.get(id);
}

// Change the status (PAID / FAILED) and return the updated transaction
function updateStatus(id, status) {
  const transaction = transactions.get(id);
  if (!transaction) {
    return undefined;
  }

  transaction.status = status;
  transaction.updated_at = new Date().toISOString();
  return transaction;
}

module.exports = { createTransaction, getTransaction, updateStatus };