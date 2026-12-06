require('dotenv').config()

const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')

const app = express()
const PORT = process.env.PORT || 5000

app.use(helmet())

app.use(cors({
  origin: 'http://localhost:5173',
}))

app.use(express.json({ limit: '10kb' }))

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
}))

app.get('/', (req, res) => {
  res.json({
    message: 'Islamic Graduation Gallery API is running!',
  })
})

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Backend is working correctly.',
  })
})

app.listen(PORT, () => {
  console.log(`Gallery server running at http://localhost:${PORT}`)
})
