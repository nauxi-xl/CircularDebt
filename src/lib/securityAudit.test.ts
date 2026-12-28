import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '../..')

describe('UI & Security invariants', () => {
  it('removes quick-copy pills from VietQrCard and styles.css', () => {
    const qrCard = readFileSync(resolve(root, 'src/components/VietQrCard.tsx'), 'utf8')
    const css = readFileSync(resolve(root, 'src/styles.css'), 'utf8')

    expect(qrCard).not.toContain('Chép STK')
    expect(qrCard).not.toContain('Chép số tiền')
    expect(qrCard).not.toContain('Chép nội dung')
    expect(qrCard).not.toContain('copy-pills')
    expect(css).not.toContain('.copy-pills')
  })

  it('enforces PIN verification and drops old non-PIN overloads in supabase/schema.sql', () => {
    const sql = readFileSync(resolve(root, 'supabase/schema.sql'), 'utf8')

    // Never expose pin_hash value in serializer (only boolean hasPin)
    const serializeStart = sql.indexOf('create or replace function app_private.serialize_group')
    const serializeEnd = sql.indexOf('$$;', serializeStart)
    const serializeBody = sql.slice(serializeStart, serializeEnd)
    expect(serializeBody).toContain("'hasPin', (g.pin_hash is not null)")
    expect(serializeBody).not.toContain("'pinHash'")
    expect(serializeBody).not.toContain("'pin_hash'")

    // All write RPCs must enforce app_private.require_write and drop old signatures
    const writeFns = [
      'set_group_pin',
      'rotate_group_secret',
      'rename_group',
      'add_member',
      'rename_member',
      'update_member_qr',
      'delete_member',
      'add_category',
      'rename_category',
      'delete_category',
      'save_transaction',
      'delete_transaction',
      'restore_transaction',
      'purge_transaction',
      'import_group_json',
    ]
    for (const fn of writeFns) {
      const idx = sql.indexOf(`create or replace function public.${fn}`)
      expect(idx).toBeGreaterThan(-1)
      const end = sql.indexOf('$$;', idx)
      expect(sql.slice(idx, end)).toContain('app_private.require_write')
    }

    expect(sql).toContain('drop function if exists public.save_transaction(text, jsonb);')
    expect(sql).toContain('public.resolve_group_code(text)')
    expect(sql).toContain('public.verify_group_pin(text, text)')
    expect(sql).toContain('public.rotate_group_secret(text, text, text, text)')
  })
})
