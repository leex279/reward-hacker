import { renderBoard } from '../render/board'
import { chapter1 } from '../sim/levels'
import { createState } from '../sim/state'
import './style.css'

const state = createState(chapter1[0], [])
renderBoard(document.getElementById('app')!, state)
