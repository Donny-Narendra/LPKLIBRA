import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import ComparisonSection from './components/ComparisonSection';
import CurriculumSection from './components/CurriculumSection';
import PricingSection from './components/PricingSection';
import ReviewsSection from './components/ReviewsSection';
import FaqSection from './components/FaqSection';
import Footer from './components/Footer';
import FloatingWhatsApp from './components/FloatingWhatsApp';

export default function App() {
  return (
    <div className="min-h-screen flex flex-col bg-brand-canvas text-slate-800">
      <Navbar />
      <main id="top" className="flex-1">
        <HeroSection />
        <ComparisonSection />
        <CurriculumSection />
        <PricingSection />
        <ReviewsSection />
        <FaqSection />
      </main>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
