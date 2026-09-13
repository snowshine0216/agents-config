import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const templatePath = new URL('../../../templates/plan-template.md', import.meta.url)

test('staged plan template pins the executable Stage 0 gate hook contract', async () => {
  const template = await readFile(templatePath, 'utf8')

  assert.match(template, /## Stage closure gate hook \(required for staged work\)/)
  assert.match(template, /Ship and stage-done[\s\S]*Implement verifies the hook is present but does not execute it[\s\S]*before code/i)
  assert.match(template, /"argv": \["<executable>", "<script>", "--stage", "<stage-id>", "--contract", "<exact-contract-path>", "--receipt", "<exact-receipt-path>", "--evidence-root", "<exact-evidence-root>"\]/)
  assert.match(template, /"expected": \{"schema": "cdt-stage-gate-result\/v1", "status": "ready", "stageId": "<stage-id>", "gate": "stage-evidence", "planSha256": "<sha256>", "packetSha256": "<sha256>", "contractSha256": "<sha256>", "issues": \[\]\}/)
})
