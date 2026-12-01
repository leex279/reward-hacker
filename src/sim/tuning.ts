import config from '../../config/tuning.json'
import { parseTuning } from './level'

export const tuning = parseTuning(config)
