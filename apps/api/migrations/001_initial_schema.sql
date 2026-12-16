CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TYPE user_role AS ENUM ('worker', 'consumer', 'admin');
CREATE TYPE availability_status AS ENUM ('available', 'tomorrow', 'unavailable');
CREATE TYPE verification_status AS ENUM ('unverified', 'submitted', 'verified');
CREATE TYPE contact_method AS ENUM ('phone', 'whatsapp', 'chat');
CREATE TYPE contact_status AS ENUM ('initiated', 'in_progress', 'completed', 'disputed', 'reported', 'cancelled');
CREATE TYPE review_direction AS ENUM ('consumer_to_worker', 'worker_to_consumer');
CREATE TYPE report_reason AS ENUM ('fake_profile', 'no_show', 'overcharge', 'abusive', 'spam', 'other');
CREATE TYPE report_status AS ENUM ('open', 'under_review', 'resolved', 'dismissed');
CREATE TYPE subscription_plan AS ENUM ('featured', 'leads_pack', 'verified_plus');
CREATE TYPE subscription_status AS ENUM ('active', 'expired', 'cancelled');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone VARCHAR(15) NOT NULL UNIQUE,
  role user_role,
  name VARCHAR(100),
  profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ,
  CHECK (NOT profile_completed OR (role IS NOT NULL AND name IS NOT NULL))
);

CREATE TABLE workers (
  id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  skill_category VARCHAR(50) NOT NULL,
  skill_tags TEXT[] NOT NULL DEFAULT '{}',
  years_experience SMALLINT NOT NULL CHECK (years_experience >= 0),
  city VARCHAR(100) NOT NULL,
  locality VARCHAR(150),
  location GEOGRAPHY(POINT, 4326),
  daily_rate_inr INTEGER CHECK (daily_rate_inr IS NULL OR daily_rate_inr >= 0),
  hourly_rate_inr INTEGER CHECK (hourly_rate_inr IS NULL OR hourly_rate_inr >= 0),
  availability_status availability_status NOT NULL DEFAULT 'available',
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 0.0 CHECK (rating_avg BETWEEN 0 AND 5),
  total_reviews INTEGER NOT NULL DEFAULT 0 CHECK (total_reviews >= 0),
  profile_photo_url TEXT,
  work_photo_urls TEXT[] NOT NULL DEFAULT '{}',
  bio TEXT CHECK (bio IS NULL OR char_length(bio) <= 300),
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  aadhaar_hash TEXT,
  contact_reveals_today SMALLINT NOT NULL DEFAULT 0 CHECK (contact_reveals_today >= 0),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  suspension_reason TEXT,
  featured_until DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (cardinality(work_photo_urls) <= 5)
);

CREATE TABLE consumer_profiles (
  id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  saved_worker_ids UUID[] NOT NULL DEFAULT '{}',
  contact_count_today SMALLINT NOT NULL DEFAULT 0 CHECK (contact_count_today >= 0),
  is_verified_consumer BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES workers(id),
  consumer_id UUID NOT NULL REFERENCES consumer_profiles(id),
  contact_method contact_method NOT NULL,
  job_description TEXT CHECK (job_description IS NULL OR char_length(job_description) <= 500),
  status contact_status NOT NULL DEFAULT 'initiated',
  contacted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  worker_rated BOOLEAN NOT NULL DEFAULT FALSE,
  consumer_rated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID REFERENCES contacts(id),
  reviewer_id UUID NOT NULL REFERENCES users(id),
  reviewee_id UUID NOT NULL REFERENCES users(id),
  direction review_direction NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT CHECK (review_text IS NULL OR char_length(review_text) <= 500),
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id),
  reported_worker_id UUID NOT NULL REFERENCES workers(id),
  reason report_reason NOT NULL,
  description TEXT,
  status report_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE otp_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone VARCHAR(15) NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  is_used BOOLEAN NOT NULL DEFAULT FALSE,
  attempt_count SMALLINT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES workers(id),
  plan subscription_plan NOT NULL,
  amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
  payment_ref TEXT,
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  status subscription_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE search_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consumer_id UUID REFERENCES users(id) ON DELETE SET NULL,
  skill_query VARCHAR(100),
  city_query VARCHAR(100),
  locality_query VARCHAR(150),
  result_count SMALLINT NOT NULL DEFAULT 0 CHECK (result_count >= 0),
  searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workers_location ON workers USING GIST (location);
CREATE INDEX idx_workers_skill_city ON workers (skill_category, city);
CREATE INDEX idx_workers_availability_city ON workers (availability_status, city);
CREATE INDEX idx_workers_rating ON workers (rating_avg DESC);
CREATE INDEX idx_workers_created_at ON workers (created_at DESC);
CREATE INDEX idx_contacts_consumer_contacted ON contacts (consumer_id, contacted_at DESC);
CREATE INDEX idx_contacts_worker_contacted ON contacts (worker_id, contacted_at DESC);
CREATE INDEX idx_reviews_reviewee_created ON reviews (reviewee_id, created_at DESC) WHERE is_hidden = FALSE;
CREATE INDEX idx_reports_worker_created ON reports (reported_worker_id, created_at DESC);
CREATE INDEX idx_reports_status_created ON reports (status, created_at DESC);
CREATE INDEX idx_otp_logs_phone_created ON otp_logs (phone, created_at DESC);
CREATE INDEX idx_otp_logs_expiry ON otp_logs (expires_at);
CREATE INDEX idx_search_logs_searched_at ON search_logs (searched_at DESC);
