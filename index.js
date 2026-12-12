const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); //Added For IP Whitelisting

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const dotenv = require("dotenv");

const connectDB = require("./src/config/db");

const adminRoutes = require("./src/routes/admin.routes");
const staffRoutes = require("./src/routes/staff.routes");
const clientRoutes = require("./src/routes/client.routes");
const hoardingRoutes = require("./src/routes/hoarding.routes");
const proofRoutes = require("./src/routes/proof.routes");
const accountDeletionRoutes = require("./src/routes/accountDeletion.routes");
const adminAccountDeletionRoutes = require("./src/routes/adminAccountDeletion.routes");
const publicPagesRoutes = require("./src/routes/publicPages.routes");
const path = require("path");

const { notFound, errorHandler } = require("./src/middlewares/error.middleware");

dotenv.config();

const app = express();

// Behind Render's proxy: lets req.ip be the real client IP for rate limiting.
app.set("trust proxy", 1);

connectDB();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "ADINN Outdoor API running successfully"
  });
});

// Public legal pages (Google Play Console URLs) and their static assets.
app.use("/assets", express.static(path.join(__dirname, "public", "assets"), { maxAge: "1d" }));
app.use(publicPagesRoutes);

app.use("/api/admin/account-deletion", adminAccountDeletionRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/client", clientRoutes);
app.use("/api/hoardings", hoardingRoutes);
app.use("/api/proofs", proofRoutes);
app.use("/api/account-deletion", accountDeletionRoutes);




app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});