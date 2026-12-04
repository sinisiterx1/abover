import { supabase } from './supabase'
import type {
  FriendActivity,
  Friendship,
  PublicProfile,
  Space,
  SpaceMember,
} from './types'

export interface FriendEntry {
  friendship: Friendship
  profile: PublicProfile
}

export function inviteUrl(code: string) {
  return `${window.location.origin}/join/${code}`
}

export function isOnline(lastSeen: string | null | undefined) {
  if (!lastSeen) return false
  return Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000
}

export async function fetchProfiles(ids: string[]): Promise<Record<string, PublicProfile>> {
  const unique = [...new Set(ids.filter(Boolean))]
  if (unique.length === 0) return {}
  const { data, error } = await supabase
    .from('public_profiles')
    .select('*')
    .in('id', unique)
  if (error) throw new Error(error.message)
  return Object.fromEntries((data as PublicProfile[]).map((profile) => [profile.id, profile]))
}

export async function fetchFriendshipEntries(): Promise<FriendEntry[]> {
  const { data: me, error: authError } = await supabase.auth.getUser()
  if (authError || !me.user) return []
  const uid = me.user.id

  const { data, error } = await supabase
    .from('friendships')
    .select('*')
    .eq('status', 'accepted')
    .or(`requester.eq.${uid},addressee.eq.${uid}`)
  if (error) throw new Error(error.message)

  const friendships = (data ?? []) as Friendship[]
  const otherIds = friendships.map((row) => (row.requester === uid ? row.addressee : row.requester))
  const profiles = await fetchProfiles(otherIds)

  return friendships
    .map((friendship) => {
      const otherId = friendship.requester === uid ? friendship.addressee : friendship.requester
      const profile = profiles[otherId]
      return profile ? { friendship, profile } : null
    })
    .filter((entry): entry is FriendEntry => Boolean(entry))
}

export async function fetchIncomingRequests(): Promise<FriendEntry[]> {
  const { data: me } = await supabase.auth.getUser()
  if (!me.user) return []
  const { data, error } = await supabase
    .from('friendships')
    .select('*')
    .eq('addressee', me.user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Friendship[]
  const profiles = await fetchProfiles(rows.map((row) => row.requester))
  return rows
    .map((friendship) => {
      const profile = profiles[friendship.requester]
      return profile ? { friendship, profile } : null
    })
    .filter((entry): entry is FriendEntry => Boolean(entry))
}

export async function fetchOutgoingRequests(): Promise<FriendEntry[]> {
  const { data: me } = await supabase.auth.getUser()
  if (!me.user) return []
  const { data, error } = await supabase
    .from('friendships')
    .select('*')
    .eq('requester', me.user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Friendship[]
  const profiles = await fetchProfiles(rows.map((row) => row.addressee))
  return rows
    .map((friendship) => {
      const profile = profiles[friendship.addressee]
      return profile ? { friendship, profile } : null
    })
    .filter((entry): entry is FriendEntry => Boolean(entry))
}

export async function fetchMySpaces(): Promise<Space[]> {
  const { data: me } = await supabase.auth.getUser()
  if (!me.user) return []
  const { data: memberships, error } = await supabase
    .from('space_members')
    .select('space_id')
    .eq('user_id', me.user.id)
  if (error) throw new Error(error.message)
  const ids = (memberships ?? []).map((row) => row.space_id)
  if (ids.length === 0) return []
  const { data, error: spaceError } = await supabase
    .from('spaces')
    .select('*')
    .in('id', ids)
    .order('created_at', { ascending: true })
  if (spaceError) throw new Error(spaceError.message)
  return (data ?? []) as Space[]
}

export async function fetchMembers(spaceId: string): Promise<(SpaceMember & { profile: PublicProfile })[]> {
  const { data, error } = await supabase
    .from('space_members')
    .select('*')
    .eq('space_id', spaceId)
  if (error) throw new Error(error.message)
  const members = (data ?? []) as SpaceMember[]
  const profiles = await fetchProfiles(members.map((member) => member.user_id))
  return members
    .map((member) => ({ ...member, profile: profiles[member.user_id] }))
    .filter((member): member is SpaceMember & { profile: PublicProfile } => Boolean(member.profile))
}

export async function fetchFriendActivity(userId?: string): Promise<FriendActivity[]> {
  let query = supabase
    .from('friend_activity')
    .select('*')
    .order('completed_at', { ascending: false })
    .limit(24)
  if (userId) query = query.eq('user_id', userId)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as FriendActivity[]
}

/** Upload a new avatar, then delete the previous file from storage. */
export async function uploadAvatar(
  userId: string,
  file: File,
  previousUrl: string | null,
): Promise<{ url?: string; error?: string }> {
  if (!file.type.startsWith('image/')) return { error: 'Choose an image file.' }
  if (file.size > 4 * 1024 * 1024) return { error: 'Choose an image under 4 MB.' }

  const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension || 'jpg'}`

  const { error } = await supabase.storage.from('avatars').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  })
  if (error) return { error: error.message }

  const { data } = supabase.storage.from('avatars').getPublicUrl(path)
  if (previousUrl) {
    const oldPath = avatarPath(previousUrl)
    if (oldPath && oldPath !== path) {
      const { error: removeError } = await supabase.storage.from('avatars').remove([oldPath])
      if (removeError) console.warn('Old avatar was not removed', removeError.message)
    }
  }
  return { url: data.publicUrl }
}

export function avatarPath(url: string): string | null {
  const marker = '/storage/v1/object/public/avatars/'
  const index = url.indexOf(marker)
  if (index === -1) return null
  return decodeURIComponent(url.slice(index + marker.length))
}
