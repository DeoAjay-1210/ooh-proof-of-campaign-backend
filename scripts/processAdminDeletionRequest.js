/*
  Backend-team tool for Admin/Staff account deletion requests.

  Use it when no other Admin can process a request (for example the only
  Admin asked for their own account to be deleted).

  Usage:
    node scripts/processAdminDeletionRequest.js list [pending|processing|completed|rejected]
    node scripts/processAdminDeletionRequest.js processing <REQUEST_ID> "remarks"
    node scripts/processAdminDeletionRequest.js completed  <REQUEST_ID> "remarks" [--allow-last-admin]
    node scripts/processAdminDeletionRequest.js rejected   <REQUEST_ID> "rejection reason"
*/

const dotenv = require("dotenv");
dotenv.config();

const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const {
  listRequests,
  processRequest,
  formatForAdmin
} = require("../src/services/adminAccountDeletion.service");

const run = async () => {
  const [command, requestId, text, ...flags] = process.argv.slice(2);

  await connectDB();

  if (command === "list") {
    const data = await listRequests({ status: requestId, limit: 100 });
    console.table(
      data.requests.map((r) => ({
        requestId: r.requestId,
        accountType: r.accountType,
        status: r.status,
        submittedAt: r.submittedAt && r.submittedAt.toISOString(),
        channel: r.channel
      }))
    );
    return;
  }

  if (!["processing", "completed", "rejected"].includes(command) || !requestId) {
    console.log("See usage at the top of scripts/processAdminDeletionRequest.js");
    process.exitCode = 1;
    return;
  }

  const updated = await processRequest({
    requestKey: requestId,
    nextStatus: command,
    remarks: command === "rejected" ? "" : text,
    rejectionReason: command === "rejected" ? text : "",
    processor: null,
    allowLastAdmin: flags.includes("--allow-last-admin")
  });

  const view = formatForAdmin(updated);
  console.log(`Request ${view.requestId} is now ${view.status}`);
};

run()
  .catch((error) => {
    console.error("Failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
