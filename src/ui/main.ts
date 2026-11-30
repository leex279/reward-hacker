import { renderBoard } from '../render/board'
import { createState } from '../sim/state'
import './style.css'

const state = createState(7, 5, { x: 0, y: 2 })
renderBoard(document.getElementById('app')!, state)
