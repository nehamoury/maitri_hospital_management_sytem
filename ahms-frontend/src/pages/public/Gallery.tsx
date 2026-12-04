import { useState, useEffect, useRef } from 'react'
import { PageHero, Section, CTASection } from '../../design-system/Layout'
import { Link } from 'react-router-dom'
import { SEO } from '../../components/SEO'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import herbsImg from '../../assets/herbs.jpg'
import panchakarmaImg from '../../assets/panchakarma.jpg'
import treatmentRoomImg from '../../assets/hero_treatment_room.png'
import blogYogaImg from '../../assets/blog_yoga.jpg'
import campusImg from '../../assets/gallery/campus.jpg'
import herbalGardenImg from '../../assets/gallery/herbal-garden.jpg'
import auditoriumImg from '../../assets/gallery/auditorium.jpg'
import libraryImg from '../../assets/gallery/library.jpg'
import classroomImg from '../../assets/gallery/classroom.jpg'
import computerLabImg from '../../assets/gallery/computer-lab.jpg'

export default function Gallery() {
  const [activeCategory, setActiveCategory] = useState('All')
  const [selectedImage, setSelectedImage] = useState<typeof images[0] | null>(null)
  const prefersReducedMotion = useReducedMotion()
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const prevFocusRef = useRef<HTMLElement | null>(null)

  const categories = ['All', 'Campus & Hospital', 'Treatments', 'Herbal Garden', 'College & Labs']

  const images = [
    { id: 1, category: 'Campus & Hospital', src: campusImg, alt: 'Maitri College & Hospital Campus' },
    { id: 2, category: 'Treatments', src: panchakarmaImg, alt: 'Classical Panchakarma Therapy' },
    { id: 3, category: 'Campus & Hospital', src: treatmentRoomImg, alt: 'Ayurvedic Therapy & Consultation Suite' },
    { id: 4, category: 'Herbal Garden', src: herbalGardenImg, alt: 'Campus Medicinal Herbal Garden' },
    { id: 5, category: 'College & Labs', src: auditoriumImg, alt: 'Academic Auditorium & Seminar Hall' },
    { id: 6, category: 'Treatments', src: herbsImg, alt: 'Ayurvedic Herbs & Brass Mortar' },
    { id: 7, category: 'College & Labs', src: libraryImg, alt: 'Central Library & Reading Room' },
    { id: 8, category: 'College & Labs', src: classroomImg, alt: 'Ayurvedic & Pharmacy Lecture Classroom' },
    { id: 9, category: 'College & Labs', src: computerLabImg, alt: 'Digital E-Library & Research Lab' },
    { id: 10, category: 'Treatments', src: blogYogaImg, alt: 'Therapeutic Yoga & Pranayama Session' },
  ]

  const filteredImages = activeCategory === 'All' ? images : images.filter(img => img.category === activeCategory)

  // Ensure modal closes if selected image is filtered out
  useEffect(() => {
    if (selectedImage && !filteredImages.find(img => img.id === selectedImage.id)) {
      setSelectedImage(null)
    }
  }, [filteredImages, selectedImage])

  // Body scroll lock & focus management
  useEffect(() => {
    if (selectedImage) {
      prevFocusRef.current = document.activeElement as HTMLElement | null
      document.body.style.overflow = 'hidden'
      requestAnimationFrame(() => closeBtnRef.current?.focus())
    } else {
      document.body.style.overflow = ''
      prevFocusRef.current?.focus?.()
    }
    return () => { document.body.style.overflow = '' }
  }, [selectedImage])

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedImage(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Calculate specific Bento grid classes based on filtered index
  const getBentoClasses = (index: number) => {
    const desktopClasses = [
      'md:col-span-2 md:row-span-2', // Large square
      'md:col-span-1 md:row-span-1', // Small square
      'md:col-span-1 md:row-span-1', // Small square
      'md:col-span-1 md:row-span-1', // Small square
      'md:col-span-2 md:row-span-1', // Wide
      'md:col-span-3 md:row-span-1', // Very wide
    ]

    const tabletClasses = [
      'sm:col-span-2 sm:row-span-1',
      'sm:col-span-1 sm:row-span-1',
      'sm:col-span-1 sm:row-span-1',
      'sm:col-span-1 sm:row-span-1',
      'sm:col-span-1 sm:row-span-1',
      'sm:col-span-2 sm:row-span-1',
    ]

    return `${desktopClasses[index % desktopClasses.length]} ${tabletClasses[index % tabletClasses.length]} col-span-1 row-span-1`
  }

  return (
    <>
      <SEO
        title="Photo Gallery"
        description="Take a visual tour of Maitri Ayurveda Hospital, our facilities, treatments, and herbal gardens."
      />

      <PageHero
        title="Photo Gallery"
        subtitle="A glimpse into the healing environment of Maitri Ayurveda."
      />

      <Section>
        {/* Category Filters */}
        <div className="flex flex-wrap justify-center gap-2 sm:gap-3 mb-8 sm:mb-12">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 sm:px-6 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-medium transition-colors ${activeCategory === cat
                ? 'bg-teal-700 text-white shadow-md'
                : 'bg-muted text-muted-foreground hover:bg-slate-200'
                }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Bento Image Grid */}
        <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4 md:gap-6 auto-rows-[200px] sm:auto-rows-[250px] md:auto-rows-[300px] grid-flow-row dense">
          <AnimatePresence mode="popLayout">
            {filteredImages.map((img, index) => (
              <motion.div
                layout
                key={img.id}
                initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{
                  duration: 0.4,
                  delay: prefersReducedMotion ? 0 : index * 0.05,
                  layout: { duration: 0.4, ease: "easeOut" }
                }}
                className={`group relative rounded-2xl sm:rounded-3xl overflow-hidden bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 ${getBentoClasses(index)}`}
                onClick={() => setSelectedImage(img)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelectedImage(img)
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`View full image: ${img.alt}`}
              >
                <motion.img
                  layoutId={`gallery-img-${img.id}`}
                  src={img.src}
                  alt={img.alt}
                  whileHover={!prefersReducedMotion ? { scale: 1.04 } : {}}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                  className="w-full h-full object-cover"
                />

                {/* Soft dark green overlay on hover */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#004d40]/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4 sm:p-6 pointer-events-none">
                  <span className="text-white font-medium text-base sm:text-lg md:text-xl transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                    {img.alt}
                  </span>
                  <span className="text-teal-200 text-xs sm:text-sm mt-1 transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300 delay-75">
                    View Image →
                  </span>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      </Section>

      {/* FLIP Image Modal */}
      <AnimatePresence>
        {selectedImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedImage.alt}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 md:p-12 overflow-y-auto"
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              onClick={() => setSelectedImage(null)}
              className="absolute inset-0 bg-black/90 backdrop-blur-md cursor-zoom-out"
              aria-hidden="true"
            />

            {/* Modal Content Container */}
            <div className="relative z-10 w-full max-w-6xl max-h-full flex flex-col items-center pointer-events-none my-auto">

              {/* Close Button */}
              <motion.button
                ref={closeBtnRef}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ delay: 0.1 }}
                onClick={() => setSelectedImage(null)}
                className="self-end mb-2 sm:mb-0 sm:absolute sm:top-2 sm:right-2 md:-right-12 md:top-0 bg-black/50 sm:bg-transparent text-white/90 hover:text-white min-h-[44px] min-w-[44px] p-2 rounded-full hover:bg-white/15 transition-colors pointer-events-auto flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-7 h-7 sm:w-8 sm:h-8" />
              </motion.button>

              {/* The FLIP Animated Image */}
              <motion.img
                layoutId={`gallery-img-${selectedImage.id}`}
                src={selectedImage.src}
                alt={selectedImage.alt}
                onError={(e) => {
                  if (e.currentTarget.src !== herbsImg) e.currentTarget.src = herbsImg
                }}
                className="w-full max-h-[70dvh] sm:max-h-[80dvh] object-contain rounded-2xl pointer-events-auto shadow-2xl"
                // Ensure the modal image doesn't scale on hover by overriding any residual hover state
                whileHover={{ scale: 1 }}
              />

              {/* Modal Metadata */}
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 15 }}
                transition={{ delay: 0.15, duration: 0.3 }}
                className="mt-6 text-center pointer-events-auto"
              >
                <h3 className="text-white text-xl md:text-2xl font-medium tracking-wide" style={{ fontFamily: "'Poppins', sans-serif" }}>
                  {selectedImage.alt}
                </h3>
                <p className="text-teal-400 mt-2 font-medium tracking-widest uppercase text-sm">
                  {selectedImage.category}
                </p>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>

      <CTASection
        title="Experience It In Person"
        subtitle="We invite you to visit our campus and experience the serenity."
      >
        <Link
          to="/contact"
          className="px-8 py-4 rounded-2xl font-semibold text-primary bg-card hover:bg-primary hover:text-white transition-colors shadow-lg"
        >
          Plan a Visit
        </Link>
      </CTASection>
    </>
  )
}
