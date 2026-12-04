import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { Switch } from './Switch.tsx'

const labels = { a: '가', b: '나', c: '다' } as const

test('switch_marks_value_and_moves_thumb', () => {
  const { container } = render(<Switch name="t" options={['a', 'b', 'c']} labels={labels} value="b" onChange={() => {}} />)
  expect((screen.getByRole('radio', { name: '나' }) as HTMLInputElement).checked).toBe(true)
  const sw = container.querySelector('.switch') as HTMLElement
  expect(sw.style.getPropertyValue('--n')).toBe('3')
  expect(sw.style.getPropertyValue('--i')).toBe('1')
})

test('switch_pick_calls_onChange', () => {
  const onChange = vi.fn()
  render(<Switch name="t" options={['a', 'b', 'c']} labels={labels} value="a" onChange={onChange} />)
  fireEvent.click(screen.getByRole('radio', { name: '다' }))
  expect(onChange).toHaveBeenCalledWith('c')
})

test('switch_label_names_radiogroup', () => {
  render(<Switch name="t" options={['a', 'b']} labels={labels} value="a" label="정렬" onChange={() => {}} />)
  expect(screen.getByRole('radiogroup', { name: '정렬' })).toBeTruthy()
})

test('switch_without_label_has_no_group_role', () => {
  render(<Switch name="t" options={['a', 'b']} labels={labels} value="a" onChange={() => {}} />)
  expect(screen.queryByRole('radiogroup')).toBeNull()
})
