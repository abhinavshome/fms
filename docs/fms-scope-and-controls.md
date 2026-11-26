# PharmaFMS scope and operational controls

## Implemented workflows

- Role controlled accounts, module access, account administration, and profile/password updates.
- Product and formulation records, planned batch creation, sequential batch steps, QA review, disposition, and material request processing.
- Material master records, receipt quarantine, quality review, approved stock, FEFO issue, and movement history.
- Deviation and CAPA records with investigation fields, root cause, resolution, due dates, and independent Quality verification of actions.
- Equipment register and scheduled preventive maintenance, calibration, qualification, and repair tasks.
- Database backed KPIs, batch list, operational alerts, review queue, administrator activity feed, and searchable audit records.

Successful authenticated API changes are attributed to the signed-in account. Business disposition changes record their old/new state and reason where applicable. The UI labels illustrative production charts and fallback data as sample/demo data.

## Controls still required before regulated use

This application is an operational prototype. It is **not a validated GMP computerized system**, validated electronic batch record, or compliant electronic-signature system. Its database audit log is not cryptographically tamper evident, and batch-step updates do not implement electronic signatures or signature re-authentication. Approval, training, document version control, retention, backup/restore qualification, and site-specific validation controls must be designed and qualified for the intended use.

The implemented work is informed by the WHO GMP principles for documented, controlled manufacturing and quality processes; EU EudraLex Volume 4 chapters covering the pharmaceutical quality system, personnel, premises/equipment, documentation, production and quality control; and FDA guidance on Part 11 controls. These references do not certify this application or establish that it meets any site's regulatory obligations.

## Local database setup

Apply migrations after configuring the API database connection:

```powershell
pnpm migrate:status
pnpm migrate:up
```

Migration 007 creates quality/CAPA and equipment maintenance records. Migration 008 adds those modules to the standard role permissions and adds the Maintenance Engineer role. System Administrators retain full access.

## References

- [WHO Good Manufacturing Practices](https://www.who.int/teams/health-product-policy-and-standards/standards-and-specifications/norms-and-standards/gmp)
- [European Commission EudraLex Volume 4](https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en)
- [FDA Part 11: Electronic Records; Electronic Signatures — Scope and Application](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/part-11-electronic-records-electronic-signatures-scope-and-application)
