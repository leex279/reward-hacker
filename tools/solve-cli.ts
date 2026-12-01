import { levels } from '../src/sim/levels'
import { checkLevel, formatReport, solve } from './solve'

const args = process.argv.slice(2)
const allSolutionsFlag = '--all-solutions'
const allSolutions = args.includes(allSolutionsFlag)
const ids = args.filter((arg) => arg !== allSolutionsFlag)
const selected = ids.length === 0 ? levels : ids.flatMap((id) => {
  const level = levels.find((candidate) => candidate.id === id)
  if (level !== undefined) return [level]
  console.error(`unknown level "${id}"`)
  process.exitCode = 1
  return []
})

let failed = 0
let warningCount = 0
for (const level of selected) {
  const result = solve(level)
  const { errors, warnings } = checkLevel(result)
  console.log(formatReport(result, allSolutions))
  for (const warning of warnings) console.warn(`  warn ${level.id}: ${warning}`)
  for (const error of errors) console.error(`  FAIL ${level.id}: ${error}`)
  if (errors.length > 0) failed += 1
  warningCount += warnings.length
}

const levelCount = selected.length
console.log(`${levelCount} level${levelCount === 1 ? '' : 's'}, ${failed} failed, ${warningCount} warning${warningCount === 1 ? '' : 's'}`)
if (failed > 0) process.exitCode = 1
