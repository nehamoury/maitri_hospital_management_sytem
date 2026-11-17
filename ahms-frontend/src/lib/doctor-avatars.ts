// ─── Shared Doctor Avatar, Portraits & Image Resolvers ──────────────────────
// Used across Home Doctor Showcase, /doctors, /departments, and Doctor Detail

export const DOCTOR_PORTRAITS: Record<string, string> = {
  'dr-shilpa-shetty':
    'https://images.unsplash.com/photo-1594824813511-13c54432a1df?auto=format&fit=crop&w=400&q=80',
  'dr-demo-panchakarma':
    'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=80',
  'dr-hiraman-das-banjare':
    'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=400&q=80',
  'dr-rashmi-chhaturvedi':
    'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=400&q=80',
  'dr-darshna-bharati':
    'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=400&q=80',
  'dr-manju-jangde':
    'https://images.unsplash.com/photo-1594824813511-13c54432a1df?auto=format&fit=crop&w=400&q=80',
  'dr-diksha-singh':
    'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=400&q=80',
  'dr-vinod-kumar-nishad':
    'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=400&q=80',
  'dr-ravindra-prasad-gupta':
    'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=80',
  'dr-damini-gayakwad':
    'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=400&q=80',
  'dr-deepesh-chandraul':
    'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=400&q=80',
  'dr-neelofar-haque':
    'https://images.unsplash.com/photo-1594824813511-13c54432a1df?auto=format&fit=crop&w=400&q=80',
  'dr-ravindra-singh-patil':
    'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=400&q=80',
  'dr-tridevdhar':
    'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=80',
  'dr-demo-sharma':
    'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=400&q=80',
  'dr-ananya-sharma':
    'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=400&q=80',
  'dr-raghav-nair':
    'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=80',
  'dr-meera-iyer':
    'https://images.unsplash.com/photo-1594824813511-13c54432a1df?auto=format&fit=crop&w=400&q=80',
  'dr-vikram-desai':
    'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=400&q=80',
  'dr-kavya-menon':
    'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=400&q=80',
  'dr-arjun-patil':
    'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=400&q=80',
}

export function getDoctorGender(name: string): 'male' | 'female' {
  const femaleNames = [
    'shilpa',
    'rashmi',
    'darshna',
    'manju',
    'diksha',
    'damini',
    'neelofar',
    'ananya',
    'meera',
    'kavya',
    'priya',
    'sunita',
    'pooja',
    'neha',
    'anita',
  ]
  const lower = (name || '').toLowerCase()
  return femaleNames.some((fn) => lower.includes(fn)) ? 'female' : 'male'
}

export function getDoctorPhoto(doc: {
  name?: string
  image?: string
  image_url?: string
  slug?: string
}): string | undefined {
  const img = doc.image || doc.image_url
  if (img && !img.includes('undefined')) return img
  if (doc.slug && DOCTOR_PORTRAITS[doc.slug]) return DOCTOR_PORTRAITS[doc.slug]

  const gender = getDoctorGender(doc.name || '')
  return gender === 'female'
    ? 'https://images.unsplash.com/photo-1594824813511-13c54432a1df?auto=format&fit=crop&w=400&q=80'
    : 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=80'
}

export function getDoctorInitials(name: string): string {
  return (
    name
      .replace(/^dr\.\s*/i, '')
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'DR'
  )
}

