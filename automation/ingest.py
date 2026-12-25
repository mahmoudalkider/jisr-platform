"""
JISR opportunity collector.
Sources are public APIs with their own usage terms. Review each provider's terms
before production use. This script never logs into sites or bypasses restrictions.
"""
import os, re, hashlib, html, logging
from datetime import datetime, timezone
import requests
from dateutil import parser as dateparser

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
HEADERS = {
    "apikey": SUPABASE_SERVICE_ROLE_KEY,
    "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "resolution=merge-duplicates,return=minimal"
}
TIMEOUT = 25

def clean_text(value):
    if not value:
        return ""
    value = re.sub(r"<[^>]+>", " ", str(value))
    value = html.unescape(value)
    return re.sub(r"\s+", " ", value).strip()

def parse_date(value):
    if not value:
        return None
    try:
        dt = dateparser.parse(value)
        if not dt.tzinfo:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        return None

def classify_mode(text, location=""):
    s = f"{text} {location}".lower()
    if any(x in s for x in ["remote", "work from home", "anywhere", "عن بعد"]):
        return "remote"
    if any(x in s for x in ["hybrid", "جزئي عن بعد"]):
        return "hybrid"
    if location or any(x in s for x in ["on-site", "onsite", "in person", "حضوري"]):
        return "onsite"
    return "unspecified"

def classify_type(title, description):
    s = f"{title} {description}".lower()
    if any(x in s for x in ["intern", "internship", "trainee", "training", "متدرب", "تدريب"]):
        return "internship"
    return "job"

def make_external_id(source, url, title):
    raw = f"{source}|{url or ''}|{title}".lower()
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def url_is_reachable(url):
    """Basic technical check only; reachability does NOT prove employer legitimacy."""
    if not url or not url.startswith("https://"):
        return False
    try:
        response = requests.get(url, timeout=12, allow_redirects=True,
                                stream=True, headers={"User-Agent": "JISR-opportunity-index/1.0"})
        ok = response.status_code < 400 and response.url.startswith("https://")
        response.close()
        return ok
    except Exception:
        return False

def normalize(source, title, organization, description, url, apply_url=None,
              location="", country=None, published=None, deadline=None):
    title = clean_text(title)
    organization = clean_text(organization) or source
    description = clean_text(description)
    if not title or not url or not url.startswith("http"):
        return None
    full = f"{title} {description} {location}"
    # Basic quality gate: only opportunities with a plausible work/training title
    if len(title) < 5 or len(full) < 12:
        return None
    if not url_is_reachable(url):
        logging.info("Skipping unreachable/non-HTTPS source URL: %s", url)
        return None
    work_mode = classify_mode(full, location)
    country_value = country or (clean_text(location) if location else None)
    return {
        "external_id": make_external_id(source, url, title),
        "title": title[:250],
        "organization": organization[:200],
        "description": description[:5000] or None,
        "opportunity_type": classify_type(title, description),
        "work_mode": work_mode,
        "country": country_value[:120] if country_value else None,
        "city": None,
        "source_name": source,
        "source_url": url,
        "apply_url": apply_url or url,
        "published_at": parse_date(published),
        "deadline": parse_date(deadline),
        "employment_type": None,
        "experience_level": "غير محدد",
        "eligibility": None,
        "status": "published",
        "verified_at": datetime.now(timezone.utc).isoformat(),
        "verification_note": "اجتاز فحص HTTPS وإمكانية الوصول والحقول الأساسية فقط؛ هذا لا يثبت موثوقية صاحب العمل."
    }

def fetch_remotive():
    out = []
    # Remotive API: check current API terms and attribution requirements.
    try:
        data = requests.get("https://remotive.com/api/remote-jobs", timeout=TIMEOUT,
                            headers={"User-Agent": "JISR-opportunity-index/1.0"}).json()
        for x in data.get("jobs", [])[:150]:
            out.append(normalize(
                "Remotive", x.get("title"), x.get("company_name"), x.get("description"),
                x.get("url"), x.get("url"), x.get("candidate_required_location"),
                x.get("candidate_required_location"), x.get("publication_date")
            ))
    except Exception as exc:
        logging.warning("Remotive fetch failed: %s", exc)
    return [x for x in out if x]

def fetch_arbeitnow():
    out = []
    try:
        data = requests.get("https://www.arbeitnow.com/api/job-board-api",
                            timeout=TIMEOUT, headers={"User-Agent": "JISR-opportunity-index/1.0"}).json()
        for x in data.get("data", [])[:100]:
            location = x.get("location") or ""
            tags = " ".join(x.get("tags") or [])
            description = f"{x.get('description','')} {tags}"
            out.append(normalize(
                "Arbeitnow", x.get("title"), x.get("company_name"), description,
                x.get("url"), x.get("url"), location, location, x.get("created_at")
            ))
    except Exception as exc:
        logging.warning("Arbeitnow fetch failed: %s", exc)
    return [x for x in out if x]

def fetch_reliefweb():
    out = []
    try:
        url = "https://api.reliefweb.int/v1/jobs"
        payload = {
            "appname": "jisr-student-platform",
            "limit": 100,
            "sort": ["date.created:desc"],
            "fields": {"include": ["title", "body", "url", "date", "country", "source", "career_categories"]}
        }
        data = requests.post(url, json=payload, timeout=TIMEOUT,
                             headers={"User-Agent": "JISR-opportunity-index/1.0"}).json()
        for x in data.get("data", []):
            f = x.get("fields", {})
            countries = f.get("country") or []
            country = ", ".join(c.get("name", "") for c in countries if c.get("name"))
            sources = f.get("source") or []
            org = ", ".join(s.get("name", "") for s in sources if s.get("name")) or "ReliefWeb listing"
            dates = f.get("date", {})
            out.append(normalize(
                "ReliefWeb", f.get("title"), org, f.get("body"), f.get("url"),
                f.get("url"), country, country, dates.get("created")
            ))
    except Exception as exc:
        logging.warning("ReliefWeb fetch failed: %s", exc)
    return [x for x in out if x]

def publish(records):
    if not records:
        logging.info("No valid records to upsert.")
        return
    endpoint = f"{SUPABASE_URL}/rest/v1/opportunities?on_conflict=external_id"
    total = 0
    # Post in small batches
    for start in range(0, len(records), 50):
        batch = records[start:start+50]
        response = requests.post(endpoint, headers=HEADERS, json=batch, timeout=TIMEOUT)
        if response.status_code >= 300:
            logging.error("Supabase rejected batch: %s %s", response.status_code, response.text[:500])
            continue
        total += len(batch)
    logging.info("Upserted %s records", total)

def expire_old():
    # Expire only records with explicit deadlines in the past.
    now = datetime.now(timezone.utc).isoformat()
    url = f"{SUPABASE_URL}/rest/v1/opportunities?deadline=lt.{now}&status=eq.published"
    headers = dict(HEADERS)
    headers["Prefer"] = "return=minimal"
    try:
        r = requests.patch(url, headers=headers, json={"status": "expired"})
        logging.info("Expiry check status: %s", r.status_code)
    except Exception as exc:
        logging.warning("Expiry update failed: %s", exc)

def main():
    records = []
    for fetcher in (fetch_remotive, fetch_arbeitnow, fetch_reliefweb):
        records.extend(fetcher())
    # Deduplicate within the same run
    unique = {x["external_id"]: x for x in records}
    logging.info("Collected %s unique candidate opportunities", len(unique))
    publish(list(unique.values()))
    expire_old()

if __name__ == "__main__":
    main()
