import { currentUser } from '../../shared/account/auth'

/** Tài khoản được miễn mất máu và mana (tên đăng nhập, chữ thường) */
const ENDLESS_ACCOUNTS: readonly string[] = ['turtle']

/** Máu và mana luôn đầy: trúng đòn không mất máu, tung chiêu không tốn MP */
export const endlessVitals = () => currentUser !== null && ENDLESS_ACCOUNTS.includes(currentUser)
