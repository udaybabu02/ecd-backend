-- ============================================
-- ECD GOVERNANCE DATABASE SCHEMA
-- Database: samdb
-- ============================================

-- ===============================
-- DROP TABLES (SAFE RESET)
-- ===============================

DROP TABLE IF EXISTS outcomes_impact CASCADE;
DROP TABLE IF EXISTS intervention_followup CASCADE;
DROP TABLE IF EXISTS referral_action CASCADE;
DROP TABLE IF EXISTS baseline_risk CASCADE;
DROP TABLE IF EXISTS environment CASCADE;
DROP TABLE IF EXISTS nutrition_extended CASCADE;
DROP TABLE IF EXISTS neuro_behavioral CASCADE;
DROP TABLE IF EXISTS developmental_risk CASCADE;
DROP TABLE IF EXISTS child_profiles CASCADE;

-- ===============================
-- MAIN TABLE
-- ===============================

CREATE TABLE child_profiles (
  child_id TEXT PRIMARY KEY,
  dob DATE,
  age_months INT,
  gender TEXT,
  awc_code INT,
  mandal TEXT,
  district TEXT,
  assessment_cycle TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- ===============================
-- DEVELOPMENTAL RISK
-- ===============================

CREATE TABLE developmental_risk (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  GM_delay INT,
  FM_delay INT,
  LC_delay INT,
  COG_delay INT,
  SE_delay INT,
  num_delays INT
);

-- ===============================
-- NEURO BEHAVIORAL
-- ===============================

CREATE TABLE neuro_behavioral (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  autism_risk TEXT,
  adhd_risk TEXT,
  behavior_risk TEXT
);

-- ===============================
-- NUTRITION EXTENDED
-- ===============================

CREATE TABLE nutrition_extended (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  underweight INT,
  stunting INT,
  wasting INT,
  anemia INT,
  nutrition_score INT,
  nutrition_risk TEXT
);

-- ===============================
-- ENVIRONMENT & CAREGIVING
-- ===============================

CREATE TABLE environment (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  parent_child_interaction_score INT,
  parent_mental_health_score INT,
  home_stimulation_score INT,
  play_materials TEXT,
  caregiver_engagement TEXT,
  language_exposure TEXT,
  safe_water TEXT,
  toilet_facility TEXT
);

-- ===============================
-- BASELINE RISK
-- ===============================

CREATE TABLE baseline_risk (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  baseline_score INT,
  baseline_category TEXT
);

-- ===============================
-- REFERRAL ACTION
-- ===============================

CREATE TABLE referral_action (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  referral_triggered TEXT,
  referral_type TEXT,
  referral_reason TEXT,
  referral_status TEXT
);

-- ===============================
-- INTERVENTION FOLLOW-UP
-- ===============================

CREATE TABLE intervention_followup (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  intervention_plan_generated TEXT,
  home_activities_assigned INT,
  followup_conducted TEXT,
  improvement_status TEXT
);

-- ===============================
-- OUTCOMES IMPACT
-- ===============================

CREATE TABLE outcomes_impact (
  child_id TEXT REFERENCES child_profiles(child_id) ON DELETE CASCADE,
  reduction_in_delay_months INT,
  domain_improvement TEXT,
  autism_risk_change TEXT,
  exit_high_risk TEXT
);

-- ===============================
-- PERFORMANCE INDEXES
-- ===============================

CREATE INDEX idx_child_district ON child_profiles(district);
CREATE INDEX idx_child_mandal ON child_profiles(mandal);
CREATE INDEX idx_child_awc ON child_profiles(awc_code);
CREATE INDEX idx_child_age ON child_profiles(age_months);

CREATE INDEX idx_baseline_category ON baseline_risk(baseline_category);
CREATE INDEX idx_referral_status ON referral_action(referral_status);