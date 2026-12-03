import { useEffect, useState } from 'react'

// Start page: shows whether the API answers. Each user story adds its own screens.
function App() {
  const [api, setApi] = useState('checking…')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((body) => setApi(body.status))
      .catch(() => setApi('not reachable'))
  }, [])

  return (
    <main>
      <h1>FAIR-AMAP</h1>
      <p>API: {api}</p>
    </main>
  )
}

export default App
