import type { AriaRole, ReactNode } from 'react'
import styles from './Alert.module.css'

/**
 * A short message with a title, tinted for a warning or a danger, in Perron's status colours.
 * ui-sdk has no alert: its Toast is for transient notices that time out, and these stay while
 * their cause lasts. `role` is `status` unless a live region around it already announces it.
 */
export function Alert({
  color,
  title,
  role = 'status',
  children,
}: {
  color: 'warning' | 'danger'
  title: string
  role?: AriaRole
  children: ReactNode
}) {
  return (
    <div className={styles.alert} data-color={color} role={role}>
      <p className={styles.title}>{title}</p>
      <p className={styles.body}>{children}</p>
    </div>
  )
}
