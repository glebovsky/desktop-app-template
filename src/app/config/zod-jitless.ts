import { z } from 'zod'

// Zod enables its JIT by probing `new Function` when the first object schema
// is created. `script-src 'self'` blocks that probe and reports it as a CSP
// violation, so keep Zod on its interpreter path. Import this module before
// any module that defines a schema.
z.config({ jitless: true })
