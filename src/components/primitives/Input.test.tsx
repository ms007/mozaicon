import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Input } from './Input'

describe('Input', () => {
  it('takes text and passes the input attributes on', async () => {
    const user = userEvent.setup()
    render(<Input aria-label="Name" aria-invalid placeholder="Enter a name" />)
    const input = screen.getByRole('textbox', { name: 'Name' })
    await user.type(input, 'Logo')
    expect(input).toHaveValue('Logo')
    expect(input).toBeInvalid()
    expect(input).toHaveAttribute('placeholder', 'Enter a name')
  })

  it('takes no text while it is disabled', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    render(<Input aria-label="Name" disabled />)
    const input = screen.getByRole('textbox', { name: 'Name' })
    await user.click(input)
    await user.keyboard('Logo')
    expect(input).toBeDisabled()
    expect(input).toHaveValue('')
  })
})
