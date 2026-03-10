import { useState, useCallback } from 'react'

const api = window.electronAPI

export default function useFileOps({ content, setContent }) {
  const [currentFile, setCurrentFile] = useState(null)

  const openFile = useCallback(async () => {
    if (!api) return
    const result = await api.openFile()
    if (!result) return
    setContent(result.content)
    setCurrentFile(result.path)
  }, [setContent])

  const saveFile = useCallback(async () => {
    if (!api) return
    if (currentFile) {
      await api.saveFile({ filePath: currentFile, content })
    } else {
      const path = await api.saveAs({ content })
      if (path) setCurrentFile(path)
    }
  }, [currentFile, content])

  const saveAs = useCallback(async () => {
    if (!api) return
    const path = await api.saveAs({ content })
    if (path) setCurrentFile(path)
  }, [content])

  return { currentFile, setCurrentFile, openFile, saveFile, saveAs }
}
