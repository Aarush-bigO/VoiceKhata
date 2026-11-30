## Summary
Describe the change, feature, or bugfix clearly.

## Related Documentation / ADR
- [ ] Updated `docs/API_SPECIFICATION.md` if endpoints changed
- [ ] Added or updated ADR under `docs/adr/` if architecture changed

## Verification Checklist
- [ ] `cd backend && pytest tests/ -v` passes with zero secrets (`GROQ_API_KEY` unset)
- [ ] `cd frontend && npm run build` succeeds cleanly
- [ ] Verified in Obsidian 3D Studio UI (`http://localhost:3000`)
