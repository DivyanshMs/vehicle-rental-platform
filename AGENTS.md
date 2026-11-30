# Project Isolation Rules & Agent Guidelines

These permanent project rules apply throughout the development of this repository.

## Core Rules

1. **Independent Project:** Treat this repository as an independent project.
2. **No Cross-Project Contamination:** Do not import, reuse, search for, or copy architecture, code, naming conventions, database designs, UI components, documentation, or decisions from any previous project.
3. **No Historical Cross-References:** Do not reference past conversations or previous project folders.
4. **Sole Source of Truth:** Treat the documentation inside this repository as the sole source of truth for product requirements and technical decisions.
5. **No Invented Decisions:** Never invent missing architecture decisions. Identify ambiguity and ask before making major changes.
6. **Justify External Additions:** Do not introduce a new library, framework, database, or external service without explaining why it is needed.
7. **Architectural Consistency:** Never replace an existing architecture simply because another architecture appears easier.
8. **Scoped Implementation:** Implement only the feature requested in the current task.
9. **Minimal Scope Footprint:** Do not modify unrelated modules or files.
10. **Authentic Functionality:** Do not generate fake functionality and describe it as working functionality.
11. **Quality & Robustness:** Every feature must include appropriate validation, error handling, and verification.
12. **Mandatory Task Completion Reporting:** After completing a development task, report:
    - Files created.
    - Files modified.
    - Dependencies added.
    - Tests executed.
    - Tests passed and failed.
    - Known limitations.

---
> **IMPORTANT:** These rules apply throughout the development of this repository.
