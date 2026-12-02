/**
 * 社区画廊接口。
 *
 * 预留：社区模块暂未接后端，页面经 services/community 读本地数据；
 * 后端就绪后由 services 切换调用本模块。
 */
import { http } from './request'
import type { PageQuery, PageResult } from '@/types/api'
import type { CommunityCategory, CommunityItem } from '@/types/community'

export interface CommunityListQuery extends PageQuery {
  category?: CommunityCategory | '全部'
}

export function fetchCommunityItems(query: CommunityListQuery = {}) {
  return http.get<PageResult<CommunityItem>>('/community/items', { params: query })
}

export function fetchCommunityCategories() {
  return http.get<CommunityCategory[]>('/community/categories')
}

export function fetchCommunityItemById(id: string) {
  return http.get<CommunityItem>(`/community/items/${encodeURIComponent(id)}`)
}
