import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import XLSX from "xlsx";
import { Pool } from "pg";
import fs from "fs";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

const upload = multer({ dest: "uploads/" });

// 1. DATABASE CONNECTION WITH SSL ADDED FOR NEON CLOUD
// 1. SMART DATABASE CONNECTION
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
  // If the host is your local computer, turn SSL off. Otherwise, turn it on for the cloud!
  ssl: process.env.DB_HOST === 'localhost' ? false : { rejectUnauthorized: false }
});

async function runSchema() {
  const client = await pool.connect();
  try {
    const schema = fs.readFileSync("./schema.sql", "utf8");
    await client.query(schema);
    console.log("✅ Tables ensured");
  } catch (err) {
    console.error("Schema error:", err);
  } finally {
    client.release();
  }
}

function findSheetByColumns(workbook, requiredColumns) {
  const safeRequired = requiredColumns.map(c => c.toLowerCase().trim());

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    if (rows.length > 0) {
      const keys = Object.keys(rows[0]).map(k => k.toLowerCase().trim());

      if (safeRequired.every(col => keys.includes(col))) {
        return rows.map(row => {
          const cleaned = {};
          for (const key in row) {
            if (!key.startsWith("Unnamed")) {
              const safeKey = key.toLowerCase().trim();
              const matchedReq = requiredColumns.find(rc => rc.toLowerCase().trim() === safeKey);
              
              let val = row[key];
              if (typeof val === 'string') val = val.trim();

              if (matchedReq) {
                cleaned[matchedReq] = val;
              } else {
                cleaned[safeKey] = val;
              }
            }
          }
          return cleaned;
        });
      }
    }
  }
  return []; 
}

function excelDateToJSDate(serial) {
  if (!serial) return null;
  
  if (typeof serial === "string") {
    let trimmed = serial.trim().split(" ")[0]; 
    const dashParts = trimmed.split("-");
    if (dashParts.length === 3 && dashParts[0].length === 2 && dashParts[2].length === 4) {
      return `${dashParts[2]}-${dashParts[1]}-${dashParts[0]}`; 
    }
    const slashParts = trimmed.split("/");
    if (slashParts.length === 3 && slashParts[2].length === 4) {
       return `${slashParts[2]}-${slashParts[0].padStart(2, '0')}-${slashParts[1].padStart(2, '0')}`;
    }
    return trimmed; 
  }

  const utc_days = Math.floor(serial - 25569);
  const utc_value = utc_days * 86400;
  const date_info = new Date(utc_value * 1000);
  return date_info.toISOString().split("T")[0]; 
}

app.post("/upload", upload.single("file"), async (req, res) => {
  console.log("🚀🚀🚀 UPLOAD HIT: NO-CONFLICT CLEAN SLATE VERSION 🚀🚀🚀");
  
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  const client = await pool.connect();

  try {
    const workbook = XLSX.readFile(req.file.path);
    await client.query("BEGIN");

    console.log("Wiping old data...");
    await client.query(`
      TRUNCATE TABLE 
        child_profiles, developmental_risk, neuro_behavioral, 
        nutrition_extended, environment, baseline_risk, 
        referral_action, intervention_followup, outcomes_impact 
      CASCADE;
    `);

    // ===============================
    // 1️⃣ CHILD PROFILES
    // ===============================
    const childProfiles = findSheetByColumns(workbook, ["child_id", "dob", "age_months", "district"]);
    if (childProfiles.length === 0) throw new Error("Could not find Registration sheet.");

    for (const row of childProfiles) {
      await client.query(
        `INSERT INTO child_profiles (child_id, dob, age_months, gender, awc_code, mandal, district, assessment_cycle)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [row.child_id, excelDateToJSDate(row.dob), row.age_months || null, row.gender || null, row.awc_code || null, row.mandal || null, row.district || null, row.assessment_cycle || null]
      );
    }

    // ===============================
    // 2️⃣ DEVELOPMENTAL RISK 
    // ===============================
    const devRisk = findSheetByColumns(workbook, ["child_id", "GM_delay", "FM_delay", "num_delays"]);
    for (const row of devRisk) {
      await client.query(
        `INSERT INTO developmental_risk (child_id, gm_delay, fm_delay, lc_delay, cog_delay, se_delay, num_delays)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [row.child_id, row.GM_delay || 0, row.FM_delay || 0, row.LC_delay || 0, row.COG_delay || 0, row.SE_delay || 0, row.num_delays || 0]
      );
    }

    // ===============================
    // 3️⃣ NEURO BEHAVIORAL
    // ===============================
    const neuro = findSheetByColumns(workbook, ["child_id", "autism_risk", "adhd_risk", "behavior_risk"]);
    for (const row of neuro) {
      await client.query(
        `INSERT INTO neuro_behavioral (child_id, autism_risk, adhd_risk, behavior_risk)
        VALUES ($1,$2,$3,$4)`,
        [row.child_id, row.autism_risk || null, row.adhd_risk || null, row.behavior_risk || null]
      );
    }

    // ===============================
    // 4️⃣ NUTRITION
    // ===============================
    const nutrition = findSheetByColumns(workbook, ["child_id", "underweight", "stunting", "nutrition_risk"]);
    for (const row of nutrition) {
      await client.query(
        `INSERT INTO nutrition_extended (child_id, underweight, stunting, wasting, anemia, nutrition_score, nutrition_risk)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [row.child_id, row.underweight || 0, row.stunting || 0, row.wasting || 0, row.anemia || 0, row.nutrition_score || 0, row.nutrition_risk || null]
      );
    }

    // ===============================
    // 5️⃣ ENVIRONMENT
    // ===============================
    const environment = findSheetByColumns(workbook, ["child_id", "parent_child_interaction_score"]);
    for (const row of environment) {
      await client.query(
        `INSERT INTO environment (child_id, parent_child_interaction_score, parent_mental_health_score, home_stimulation_score, play_materials, caregiver_engagement, language_exposure, safe_water, toilet_facility)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [row.child_id, row.parent_child_interaction_score || 0, row.parent_mental_health_score || 0, row.home_stimulation_score || 0, row.play_materials || null, row.caregiver_engagement || null, row.language_exposure || null, row.safe_water || null, row.toilet_facility || null]
      );
    }

    // ===============================
    // 6️⃣ BASELINE RISK
    // ===============================
    const baseline = findSheetByColumns(workbook, ["child_id", "baseline_score", "baseline_category"]);
    for (const row of baseline) {
      await client.query(
        `INSERT INTO baseline_risk (child_id, baseline_score, baseline_category)
        VALUES ($1,$2,$3)`,
        [row.child_id, row.baseline_score || 0, row.baseline_category || null]
      );
    }

    // ===============================
    // 7️⃣ REFERRAL ACTION
    // ===============================
    const referral = findSheetByColumns(workbook, ["child_id", "referral_triggered", "referral_type"]);
    for (const row of referral) {
      await client.query(
        `INSERT INTO referral_action (child_id, referral_triggered, referral_type, referral_reason, referral_status)
        VALUES ($1,$2,$3,$4,$5)`,
        [row.child_id, row.referral_triggered || null, row.referral_type || null, row.referral_reason || null, row.referral_status || null]
      );
    }

    // ===============================
    // 8️⃣ INTERVENTION FOLLOWUP
    // ===============================
    const followup = findSheetByColumns(workbook, ["child_id", "intervention_plan_generated"]);
    for (const row of followup) {
      await client.query(
        `INSERT INTO intervention_followup (child_id, intervention_plan_generated, home_activities_assigned, followup_conducted, improvement_status)
        VALUES ($1,$2,$3,$4,$5)`,
        [row.child_id, row.intervention_plan_generated || null, row.home_activities_assigned || 0, row.followup_conducted || null, row.improvement_status || null]
      );
    }

    // ===============================
    // 9️⃣ OUTCOMES IMPACT
    // ===============================
    const outcomes = findSheetByColumns(workbook, ["child_id", "reduction_in_delay_months"]);
    for (const row of outcomes) {
      await client.query(
        `INSERT INTO outcomes_impact (child_id, reduction_in_delay_months, domain_improvement, autism_risk_change, exit_high_risk)
        VALUES ($1,$2,$3,$4,$5)`,
        [row.child_id, row.reduction_in_delay_months || 0, row.domain_improvement || null, row.autism_risk_change || null, row.exit_high_risk || null]
      );
    }

    await client.query("COMMIT");
    fs.unlinkSync(req.file.path);
    res.json({ message: "All sheets uploaded successfully ✅" });

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Upload Error:", err.message);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.get("/ecd-data", async (req, res) => {
  const client = await pool.connect();
  try {
    const { district, mandal, awc_code, page = 1, limit = 5000 } = req.query;
    const offset = (page - 1) * limit;

    let filters = [];
    let values = [];
    let idx = 1;

    if (district) { filters.push(`cp.district = $${idx++}`); values.push(district); }
    if (mandal) { filters.push(`cp.mandal = $${idx++}`); values.push(mandal); }
    if (awc_code) { filters.push(`cp.awc_code = $${idx++}`); values.push(awc_code); }

    const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";

    const query = `
      SELECT * FROM child_profiles cp
      LEFT JOIN developmental_risk USING (child_id)
      LEFT JOIN neuro_behavioral USING (child_id)
      LEFT JOIN nutrition_extended USING (child_id)
      LEFT JOIN environment USING (child_id)
      LEFT JOIN baseline_risk USING (child_id)
      LEFT JOIN referral_action USING (child_id)
      LEFT JOIN intervention_followup USING (child_id)
      LEFT JOIN outcomes_impact USING (child_id)
      ${whereClause}
      LIMIT $${idx++} OFFSET $${idx}
    `;

    values.push(Number(limit));
    values.push(Number(offset));

    const result = await client.query(query, values);

    const formattedRows = result.rows.map(row => ({
      ...row,
      GM_delay: row.gm_delay,
      FM_delay: row.fm_delay,
      LC_delay: row.lc_delay,
      COG_delay: row.cog_delay,
      SE_delay: row.se_delay
    }));

    res.json({
      page: Number(page),
      limit: Number(limit),
      total: result.rowCount,
      data: formattedRows 
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.get("/test-db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/", (req, res) => {
  res.send("ECD Backend Running");
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, async () => {
  await runSchema();
  console.log(`Server running on port ${PORT}`);
});