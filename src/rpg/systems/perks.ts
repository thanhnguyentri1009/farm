import { currentUser } from '../../shared/account/auth'
import { CLASS_ORDER } from '../data/classes'

/** Tài khoản admin (tên đăng nhập, chữ thường): miễn mất máu và mana, nhiều ô nhân vật */
const ADMIN_ACCOUNTS: readonly string[] = ['turtle']

const isAdmin = () => currentUser !== null && ADMIN_ACCOUNTS.includes(currentUser)

/** Máu và mana luôn đầy: trúng đòn không mất máu, tung chiêu không tốn MP */
export const endlessVitals = () => isAdmin()

const SLOTS = 3
/** Admin: hai nhân vật cho mỗi class, để tạo đủ mọi class mà không phải xoá ai */
const ADMIN_SLOTS = CLASS_ORDER.length * 2
export const slotCount = () => (isAdmin() ? ADMIN_SLOTS : SLOTS)
