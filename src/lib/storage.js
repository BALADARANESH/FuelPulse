import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { getStorageInstance, isCloudReady } from './firebase'

export const uploadFile = async (userId, folder, file) => {
  if (!file) return null

  const storageInstance = getStorageInstance()
  if (isCloudReady() && storageInstance) {
    // Create a clean filename
    const timestamp = Date.now()
    const cleanName = file.name ? file.name.replace(/[^a-zA-Z0-9.]/g, '_') : 'upload'
    const path = `users/${userId}/${folder}/${timestamp}_${cleanName}`
    const storageRef = ref(storageInstance, path)

    try {
      const snapshot = await uploadBytes(storageRef, file)
      const downloadUrl = await getDownloadURL(snapshot.ref)
      return downloadUrl
    } catch (err) {
      console.warn('Firebase Storage upload failed, falling back to local base64 DataURL:', err)
    }
  }

  // Fallback to Data URL so user is never blocked during local mode or when Storage isn't enabled
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}
