import React from 'react';
import {
  BarChart3,
  Calculator,
  ClipboardList,
  UtensilsCrossed,
} from 'lucide-react';
import type { AdminLanguage } from '../../types/admin';

interface PlaceholderProps {
  lang: AdminLanguage;
}

const PlaceholderCard: React.FC<{
  icon: React.FC<{ className?: string }>;
  title: string;
  description: string;
}> = ({ icon: Icon, title, description }) => (
  <div className="rounded-2xl border border-[#EBEBE8] bg-white p-8 text-center shadow-[0_1px_4px_rgba(17,17,17,0.03)]">
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7F7F5] text-[#111111]">
      <Icon className="h-5 w-5" />
    </div>
    <h2 className="mt-4 font-display text-lg font-extrabold text-[#111111]">
      {title}
    </h2>
    <p className="mx-auto mt-1.5 max-w-md text-sm text-[#666663]">
      {description}
    </p>
  </div>
);

export const AdminOrdersPlaceholder: React.FC<PlaceholderProps> = ({
  lang,
}) => (
  <PlaceholderCard
    icon={ClipboardList}
    title={
      lang === 'fr'
        ? 'Gestion des commandes en direct'
        : 'إدارة الطلبات المباشرة'
    }
    description={
      lang === 'fr'
        ? 'Les commandes clients en temps réel (Sur place & Livraison) s’afficheront ici.'
        : 'ستظهر هنا طلبات الزبائن المباشرة (في المطعم والتوصيل) فور وصولها.'
    }
  />
);

export const AdminPosPlaceholder: React.FC<PlaceholderProps> = ({ lang }) => (
  <PlaceholderCard
    icon={Calculator}
    title={lang === 'fr' ? 'Caisse Rapide (POS)' : 'نقطة البيع السريعة (POS)'}
    description={
      lang === 'fr'
        ? 'Interface tactile de prise de commande au comptoir et d’impression directe.'
        : 'واجهة سريعة لإدخال طلبات الصندوق والطباعة الحرارية الفورية.'
    }
  />
);

export const AdminMenuPlaceholder: React.FC<PlaceholderProps> = ({ lang }) => (
  <PlaceholderCard
    icon={UtensilsCrossed}
    title={lang === 'fr' ? 'Menu, Prix & Disponibilité' : 'القائمة والأسعار والتوفر'}
    description={
      lang === 'fr'
        ? 'Ajoutez des plats, modifiez les prix ou masquez un article en rupture de stock.'
        : 'أضف أطباقاً جديدة، عدّل الأسعار أو أوقف توفر أي صنف نفد من المخزون.'
    }
  />
);

export const AdminStatsPlaceholder: React.FC<PlaceholderProps> = ({ lang }) => (
  <PlaceholderCard
    icon={BarChart3}
    title={lang === 'fr' ? 'Statistiques & Revenus' : 'الإحصائيات والمبيعات'}
    description={
      lang === 'fr'
        ? 'Suivi du chiffre d’affaires journalier et des plats les plus vendus.'
        : 'متابعة المبيعات اليومية والأطباق الأكثر طلباً.'
    }
  />
);
