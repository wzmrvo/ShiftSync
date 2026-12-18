---
type: architecture
status: proposed
---

# System Architecture

## High-level flow

Android app (React Native + TypeScript)
→ local SQLite database
→ synchronization queue
→ HTTPS REST API
→ Node.js + Express backend
→ Prisma ORM
→ cloud MySQL database

## Key design requirements
- Local-first data access.
- Offline write support.
- Reliable synchronization.
- User-specific record ownership.
- Role-based workplace permissions.
- Historical payroll snapshots.
- Audit history for sensitive edits.
- API versioning and rate limiting.

## Cloud provider
Not selected. Evaluate pricing, reliability, backups, Philippine connectivity, database support, and ease of maintenance before recommending a provider.
