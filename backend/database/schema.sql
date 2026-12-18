-- ShopInsights schema (MySQL 8+ / MariaDB 10.4+)
CREATE DATABASE IF NOT EXISTS shopinsights CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE shopinsights;

CREATE TABLE IF NOT EXISTS companies (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  email       VARCHAR(190) NOT NULL UNIQUE,
  contact     VARCHAR(150) NOT NULL,
  status      ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(150) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','company') NOT NULL,
  company_id    INT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Files uploaded by companies (the messy originals)
CREATE TABLE IF NOT EXISTS files (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  company_id    INT NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name   VARCHAR(255) NOT NULL,
  size_bytes    BIGINT NOT NULL DEFAULT 0,
  status        ENUM('pending','processing','completed','reviewed') NOT NULL DEFAULT 'pending',
  requirements  TEXT NULL,
  uploaded_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_files_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  INDEX idx_files_company (company_id),
  INDEX idx_files_status (status)
) ENGINE=InnoDB;

-- Cleaned files re-uploaded by the admin and delivered back to the company
CREATE TABLE IF NOT EXISTS cleaned_files (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  file_id       INT NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name   VARCHAR(255) NOT NULL,
  size_bytes    BIGINT NOT NULL DEFAULT 0,
  notes         TEXT NULL,
  delivered_by  INT NULL,
  delivered_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cleaned_file FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
  CONSTRAINT fk_cleaned_admin FOREIGN KEY (delivered_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_cleaned_file (file_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS requirements (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  file_id     INT NOT NULL,
  company_id  INT NOT NULL,
  title       VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  status      ENUM('pending','in_progress','completed') NOT NULL DEFAULT 'pending',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_req_file FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
  CONSTRAINT fk_req_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reviews (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  file_id     INT NOT NULL,
  company_id  INT NOT NULL,
  rating      TINYINT NOT NULL,
  comment     TEXT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rev_file FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT chk_rating CHECK (rating BETWEEN 1 AND 5),
  UNIQUE KEY uq_review_file (file_id)
) ENGINE=InnoDB;
