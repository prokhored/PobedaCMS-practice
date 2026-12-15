-- PobedaCMS — схема базы данных (учебная практика)
-- Применение: mariadb -u pobeda -p pobeda < database/schema.sql
-- ВНИМАНИЕ: скрипт пересоздаёт таблицы, данные удаляются.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS appeal_status_history;
DROP TABLE IF EXISTS appeals;
DROP TABLE IF EXISTS news_tag_links;
DROP TABLE IF EXISTS news_tags;
DROP TABLE IF EXISTS news;
DROP TABLE IF EXISTS documents;
DROP TABLE IF EXISTS document_categories;
DROP TABLE IF EXISTS houses;
DROP TABLE IF EXISTS pages;
DROP TABLE IF EXISTS site_settings;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------- пользователи
CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  login         VARCHAR(64)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  email         VARCHAR(120) NULL DEFAULT NULL,
  first_name    VARCHAR(120) NULL DEFAULT NULL,
  last_name     VARCHAR(120) NULL DEFAULT NULL,
  phone         VARCHAR(32)  NULL DEFAULT NULL,
  role          ENUM('admin','editor') NOT NULL DEFAULT 'editor',
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME     NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_login (login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------- дома
-- Адрес хранится по частям (город / улица / номер), заголовок собирается в коде.
-- Поле floors — строка, потому что у части домов этажность указана диапазоном («7-11»).
CREATE TABLE houses (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug              VARCHAR(120) NOT NULL,
  kind              ENUM('mkd','building') NOT NULL DEFAULT 'mkd',
  name              VARCHAR(120) NULL DEFAULT NULL,
  city              VARCHAR(64)  NOT NULL DEFAULT 'г. Пермь',
  street            VARCHAR(120) NOT NULL,
  house_number      VARCHAR(20)  NOT NULL,
  year_built        SMALLINT UNSIGNED NULL DEFAULT NULL,
  floors            VARCHAR(16)  NULL DEFAULT NULL,
  total_area        DECIMAL(10,2) NULL DEFAULT NULL,
  cadastral_number  VARCHAR(64)  NULL DEFAULT NULL,
  photo_path        VARCHAR(255) NULL DEFAULT NULL,
  debtors_file      VARCHAR(255) NULL DEFAULT NULL,
  is_active         TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order        SMALLINT     NOT NULL DEFAULT 0,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_houses_slug (slug),
  KEY idx_houses_active (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------- новости
CREATE TABLE news (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug         VARCHAR(191) NOT NULL,
  title        VARCHAR(255) NOT NULL,
  excerpt      VARCHAR(500) NULL DEFAULT NULL,
  content      MEDIUMTEXT   NOT NULL,
  source_url   VARCHAR(500) NULL DEFAULT NULL,
  status       ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at DATETIME     NULL DEFAULT NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_news_slug (slug),
  KEY idx_news_published (status, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE news_tags (
  id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(64) NOT NULL,
  slug VARCHAR(64) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_news_tags_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE news_tag_links (
  news_id INT UNSIGNED NOT NULL,
  tag_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (news_id, tag_id),
  KEY idx_ntl_tag (tag_id),
  CONSTRAINT fk_ntl_news FOREIGN KEY (news_id) REFERENCES news (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_ntl_tag  FOREIGN KEY (tag_id)  REFERENCES news_tags (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------ документы
CREATE TABLE document_categories (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(120) NOT NULL,
  slug       VARCHAR(64)  NOT NULL,
  sort_order SMALLINT     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_doc_categories_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Одна таблица на документы раздела «Отчётность» (category_id) и на документы
-- конкретного дома (house_id). У документа может быть только один из двух признаков.
CREATE TABLE documents (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title       VARCHAR(255) NOT NULL,
  category_id INT UNSIGNED NULL DEFAULT NULL,
  house_id    INT UNSIGNED NULL DEFAULT NULL,
  doc_date    DATE         NULL DEFAULT NULL,
  sort_order  SMALLINT     NOT NULL DEFAULT 0,
  file_path   VARCHAR(255) NULL DEFAULT NULL,
  file_name   VARCHAR(255) NULL DEFAULT NULL,
  mime_type   VARCHAR(100) NULL DEFAULT NULL,
  file_size   INT UNSIGNED NULL DEFAULT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_documents_category (category_id, doc_date),
  KEY idx_documents_house (house_id),
  CONSTRAINT fk_documents_category FOREIGN KEY (category_id) REFERENCES document_categories (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_documents_house    FOREIGN KEY (house_id)    REFERENCES houses (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------- заявки
CREATE TABLE appeals (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id    VARCHAR(24)  NOT NULL,
  full_name    VARCHAR(120) NOT NULL,
  phone        VARCHAR(32)  NOT NULL,
  house_id     INT UNSIGNED NULL DEFAULT NULL,
  address_text VARCHAR(255) NULL DEFAULT NULL,
  category     ENUM('plumbing','electric','roof','cleaning','other') NOT NULL DEFAULT 'other',
  message      TEXT         NOT NULL,
  scheduled_at DATETIME     NULL DEFAULT NULL,
  consent      TINYINT(1)   NOT NULL DEFAULT 0,
  status       ENUM('new','in_progress','done','rejected') NOT NULL DEFAULT 'new',
  source_ip    VARBINARY(16) NULL DEFAULT NULL,
  user_agent   VARCHAR(255) NULL DEFAULT NULL,
  processed_by INT UNSIGNED NULL DEFAULT NULL,
  processed_at DATETIME     NULL DEFAULT NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_appeals_public_id (public_id),
  KEY idx_appeals_status (status, created_at),
  KEY idx_appeals_house (house_id),
  CONSTRAINT fk_appeals_house FOREIGN KEY (house_id) REFERENCES houses (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_appeals_user  FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE appeal_status_history (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  appeal_id  INT UNSIGNED NOT NULL,
  status     ENUM('new','in_progress','done','rejected') NOT NULL,
  comment    VARCHAR(500) NULL DEFAULT NULL,
  changed_by INT UNSIGNED NULL DEFAULT NULL,
  changed_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ash_appeal (appeal_id, changed_at),
  CONSTRAINT fk_ash_appeal FOREIGN KEY (appeal_id) REFERENCES appeals (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_ash_user   FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------ страницы и настройки
CREATE TABLE pages (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug         VARCHAR(120) NOT NULL,
  title        VARCHAR(255) NOT NULL,
  content      MEDIUMTEXT   NOT NULL,
  is_published TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order   SMALLINT     NOT NULL DEFAULT 0,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE site_settings (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  setting_key   VARCHAR(64) NOT NULL,
  setting_value TEXT NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_site_settings_key (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------- сессии (express-mysql-session)
CREATE TABLE sessions (
  session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  expires    INT(11) UNSIGNED NOT NULL,
  data       MEDIUMTEXT COLLATE utf8mb4_bin,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB;
