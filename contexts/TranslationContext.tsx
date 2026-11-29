'use client'

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import { localeFor, setAppLanguage, translate, type Language, type Vars } from '@/lib/i18n'

export type { Language }

interface TranslationContextType {
  language: Language
  setLanguage: (lang: Language) => void
  t: typeof translations.en
  // Translate by the English text: tr('Save'), tr('{n} goals', { n })
  tr: (text: string, vars?: Vars) => string
  // For dates and numbers: 'fr-FR' in French, the device's own in English
  locale: string | undefined
}

const TranslationContext = createContext<TranslationContextType | undefined>(undefined)

export const translations = {
  en: {
    // Common
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    close: 'Close',
    loading: 'Loading...',
    error: 'Error',
    success: 'Success',
    previous: 'Previous',
    next: 'Next',
    all: 'All',
    create: 'Create',
    
    // Navigation
    nav: {
      home: 'Home',
      goals: 'Compass',
      planner: 'Planner',
      posts: 'Spirit',
      readApp: 'Library',
      profile: 'Profile',
      note: 'Journal',
      appTitle: 'Mastery',
    },
    
    // Auth
    auth: {
      login: 'Login',
      signUp: 'Sign up',
      signIn: 'Sign in',
      logout: 'Logout',
      email: 'Email',
      password: 'Password',
      newPassword: 'New password',
      repeatPassword: 'Repeat Password',
      forgotPassword: 'Forgot your password?',
      resetPassword: 'Reset Your Password',
      updatePassword: 'Update Password',
      loggingIn: 'Logging in...',
      creatingAccount: 'Creating an account...',
      saving: 'Saving...',
      sendResetLink: 'Send reset link',
      saveNewPassword: 'Save new password',
      
      // Messages
      loginPrompt: 'Enter your email below to login to your account',
      signUpPrompt: 'Create a new account',
      resetPrompt: 'Type in your email and we\'ll send you a link',
      newPasswordPrompt: 'Please enter your new password below.',
      checkEmail: 'Check Your Email',
      resetSent: 'Password reset instructions sent',
      passwordsNoMatch: 'Passwords do not match',
      dontHaveAccount: 'Don\'t have an account?',
      alreadyHaveAccount: 'Already have an account?',
      greeting: 'Hey, {email}!',
    },
    
    // Profile
    profile: {
      title: 'Profile',
      editProfile: 'Edit Profile',
      goals: 'Goals',
      completed: 'Completed',
      posts: 'Posts',
      partner: 'Partner',
      selectPartner: 'Select partner',
      noPartner: 'No partner',
      accountManagement: 'Account & Data Management',
      deleteData: 'Delete Specific Data',
      deleteAccount: 'Delete My Account',
      gdprNote: 'These actions are permanent and comply with GDPR requirements',
      language: 'Language',
      changeLanguage: 'Change Language',
    },
    
    // Goals
    goals: {
      newGoal: 'New Goal',
      createGoal: 'Create Goal',
      saveChanges: 'Save Changes',
      addCategory: 'Add new category',
      createCategory: 'Create category',
      generalStrategy: 'General Strategy',
      visionBoard: 'Vision Board',
    },
    
    // Meditations
    meditations: {
      dailyBread: 'Daily Bread',
      morningIntention: 'Morning Intention',
      eveningReflection: 'Evening Reflection',
      morningPrompt: 'What good shall I do this day?',
      eveningPrompt: 'What good have I done today?',
      copied: 'Copied!',
      dailyVerse: 'Daily Verse',
    },
    
    // Planner
    planner: {
      mood: {
        great: 'Great',
        inspired: 'Inspired',
        okay: 'Okay',
        productive: 'Productive',
        tired: 'Tired',
        stressed: 'Stressed',
      },
      newCategory: 'New category',
      thisWeek: 'This week',
    },
    
    // ReadApp
    readApp: {
      read: 'Read',
      quiz: 'Quiz',
      create: 'Create',
      bookInfo: 'Book Information',
      bookTitle: 'Book or article title',
      enterTitle: 'Please enter a book title',
      author: 'Author (optional)',
      totalPages: 'Total pages',
      source: 'Source (e.g. Kindle, Bible, Library)',
      category: 'Category',
      categories: {
        faith: 'Faith',
        selfDevelopment: 'Self Development',
        skill: 'Skill',
        philosophy: 'Philosophy',
        psychology: 'Psychology',
        leadership: 'Leadership',
        productivity: 'Productivity',
        miscellaneous: 'Miscellaneous',
      },
      bookAdded: 'Book added to shelf! 📚',
    },

    // Prayer
    prayer: {
      title: 'Prayer',
      todayCard: 'Have you prayed today?',
      prayedToday: 'Prayer done',
      markPrayed: 'Mark as Prayed',
      streak: 'day streak',
      duration: 'Duration',
      notePlaceholder: 'What did you bring before God today? (optional)',
      saveNote: 'Save note',
      requests: 'Prayer Requests',
      addRequest: 'Add',
      noRequests: 'No active prayer requests.',
      addFirst: 'Add your first one',
      answeredTitle: 'Answered Prayers',
      answered: 'Answered',
      remove: 'Remove',
      newRequest: 'New Prayer Request',
      requestPlaceholder: 'What are you bringing before God?',
      detailsPlaceholder: 'More details (optional)',
      category: 'Category',
      sharePartner: 'Share with partner',
      addRequestBtn: 'Add Request',
      markAnswered: 'Prayer Answered!',
      testimonyPlaceholder: 'How was it answered? (optional — write your testimony)',
      markAnsweredBtn: 'Mark Answered',
      categories: {
        personal: 'Personal',
        family: 'Family',
        intercession: 'Intercession',
        guidance: 'Guidance',
        healing: 'Healing',
        thanksgiving: 'Thanksgiving',
      },
    },
    
    // Money Planner
    money: {
      log: 'Log',
      charts: 'Charts',
      budget: 'Budget',
      addEntry: 'Add Entry',
      export: 'Export',
      title: 'Title',
      amount: 'Amount',
      category: 'Category',
      date: 'Date',
      type: 'Type',
      income: 'Income',
      expense: 'Expense',
      currency: 'Currency',
      noEntries: 'No entries for this period',
      expenses: 'Expenses',
      
      // Budget
      setBudget: 'Set Budget',
      setTotalBudget: 'Set total budget',
      totalBudget: 'Total Budget',
      remaining: 'Remaining',
      spent: 'Spent',
      balance: 'Balance',
      spentTotal: 'Spent',
      savedTotal: 'Saved',
      leftTotal: 'Left',
      overBudget: 'Over budget',
      nearLimit: 'Near limit',
      week: 'Week',
      month: 'Month',
      saveBudget: 'Save Budget',
      
      // Messages
      exportSuccess: 'Exported successfully',
      exportError: 'No entries to export',
      entriesExported: 'entries exported to CSV',
      deleteConfirm: 'Delete "{title}"?',
      deleteWarning: 'This action cannot be undone.',
      deleteSuccess: 'Entry deleted successfully',
      addSuccess: '{type} added successfully',
      updateSuccess: 'Entry updated successfully',
      fillAllFields: 'Please fill all fields',
      invalidAmount: 'Enter an amount greater than 0',

      // Log / charts
      uncategorized: 'Uncategorized',
      searchPlaceholder: 'Search entries...',
      weekRange: '{start} to {end}',
      editEntry: 'Edit entry',
      saveChanges: 'Save changes',
      year: 'Year',
      total: 'Total',
      noData: 'No data',
      expensesInCategory: 'Expenses in category',
      incomeInCategory: 'Income in category',
      categoryTotal: '{amount} total',
      noEntriesInCategory: 'Nothing found for this category in the selected period.',

      // Budget card
      categories: 'Categories',
      set: 'Set',
      left: 'Left',
      overBy: 'Over by',
      enterAmount: 'Enter amount',
      overAllocated: '{amount} over-allocated across categories',
      unallocated: '{amount} still unallocated',
      fullyAllocated: 'Fully allocated',
      loadBudgetError: 'Failed to load budget',
      saveBudgetError: 'Failed to save budget',

      // Categories
      manageCategories: 'Manage categories',
      categoryAddError: 'Failed to add category',
      categoryUpdateError: 'Failed to update category',
      categoryUpdated: 'Category updated',
      categoryDeleteError: 'Failed to delete category',
      categoryDeleted: 'Category deleted',
      categoryEntriesMoved: 'Existing entries were moved to Uncategorized.',
    },
  },
  
  fr: {
    // Common
    save: 'Enregistrer',
    cancel: 'Annuler',
    delete: 'Supprimer',
    edit: 'Modifier',
    close: 'Fermer',
    loading: 'Chargement...',
    error: 'Erreur',
    success: 'Succès',
    previous: 'Précédent',
    next: 'Suivant',
    all: 'Tout',
    create: 'Créer',
    
    // Navigation
    nav: {
      home: 'Accueil',
      goals: 'Boussole',
      planner: 'Agenda',
      posts: 'Esprit',
      readApp: 'Lecture',
      profile: 'Profil',
      note: 'Journal',
      appTitle: 'Mastery',
    },
    
    // Auth
    auth: {
      login: 'Connexion',
      signUp: 'S\'inscrire',
      signIn: 'Se connecter',
      logout: 'Déconnexion',
      email: 'E-mail',
      password: 'Mot de passe',
      newPassword: 'Nouveau mot de passe',
      repeatPassword: 'Répéter le mot de passe',
      forgotPassword: 'Mot de passe oublié?',
      resetPassword: 'Réinitialiser le mot de passe',
      updatePassword: 'Mettre à jour le mot de passe',
      loggingIn: 'Connexion en cours...',
      creatingAccount: 'Création du compte...',
      saving: 'Enregistrement...',
      sendResetLink: 'Envoyer le lien de réinitialisation',
      saveNewPassword: 'Enregistrer le nouveau mot de passe',
      
      // Messages
      loginPrompt: 'Saisis ton e-mail ci-dessous pour te connecter',
      signUpPrompt: 'Créer un nouveau compte',
      resetPrompt: "Saisis ton e-mail et nous t'enverrons un lien",
      newPasswordPrompt: 'Saisis ton nouveau mot de passe ci-dessous.',
      checkEmail: 'Vérifie tes e-mails',
      resetSent: 'Instructions de réinitialisation envoyées',
      passwordsNoMatch: 'Les mots de passe ne correspondent pas',
      dontHaveAccount: "Tu n'as pas de compte ?",
      alreadyHaveAccount: 'Tu as déjà un compte ?',
      greeting: 'Salut, {email}!',
    },
    
    // Profile
    profile: {
      title: 'Profil',
      editProfile: 'Modifier le profil',
      goals: 'Objectifs',
      completed: 'Terminé',
      posts: 'Publications',
      partner: 'Partenaire',
      selectPartner: 'Sélectionner un partenaire',
      noPartner: 'Aucun partenaire',
      accountManagement: 'Gestion du Compte et des Données',
      deleteData: 'Supprimer des Données Spécifiques',
      deleteAccount: 'Supprimer Mon Compte',
      gdprNote: 'Ces actions sont permanentes et conformes aux exigences RGPD',
      language: 'Langue',
      changeLanguage: 'Changer de langue',
    },
    
    // Goals
    goals: {
      newGoal: 'Nouvel objectif',
      createGoal: 'Créer un objectif',
      saveChanges: 'Enregistrer les modifications',
      addCategory: 'Ajouter une nouvelle catégorie',
      createCategory: 'Créer une catégorie',
      generalStrategy: 'Stratégie générale',
      visionBoard: 'Tableau de vision',
    },
    
    // Meditations
    meditations: {
      dailyBread: 'Pain quotidien',
      morningIntention: 'Intention du matin',
      eveningReflection: 'Réflexion du soir',
      morningPrompt: 'Quel bien vais-je faire aujourd\'hui?',
      eveningPrompt: 'Quel bien ai-je fait aujourd\'hui?',
      copied: 'Copié!',
      dailyVerse: 'Verset du jour',
    },
    
    // Planner
    planner: {
      mood: {
        great: 'Excellent',
        inspired: 'Inspiré',
        okay: 'Correct',
        productive: 'Productif',
        tired: 'Fatigué',
        stressed: 'Stressé',
      },
      newCategory: 'Nouvelle catégorie',
      thisWeek: 'Cette semaine',
    },
    
    // ReadApp
    readApp: {
      read: 'Lire',
      quiz: 'Quiz',
      create: 'Créer',
      bookInfo: 'Informations sur le livre',
      bookTitle: 'Titre du livre ou de l\'article',
      enterTitle: 'Saisis le titre du livre',
      author: 'Auteur (optionnel)',
      totalPages: 'Pages totales',
      source: 'Source (ex: Kindle, Bible, Bibliothèque)',
      category: 'Catégorie',
      categories: {
        faith: 'Foi',
        selfDevelopment: 'Développement personnel',
        skill: 'Compétence',
        philosophy: 'Philosophie',
        psychology: 'Psychologie',
        leadership: 'Leadership',
        productivity: 'Productivité',
        miscellaneous: 'Divers',
      },
      bookAdded: 'Livre ajouté à l\'étagère! 📚',
    },
    
    // Prayer
    prayer: {
      title: 'Priere',
      todayCard: 'As-tu prie aujourd\'hui?',
      prayedToday: 'Priere faite',
      markPrayed: 'Marquer comme prie',
      streak: 'jours consecutifs',
      duration: 'Duree',
      notePlaceholder: 'Qu\'as-tu apporte devant Dieu aujourd\'hui? (optionnel)',
      saveNote: 'Sauvegarder la note',
      requests: 'Intentions de priere',
      addRequest: 'Ajouter',
      noRequests: 'Aucune intention de priere active.',
      addFirst: 'Ajouter la premiere',
      answeredTitle: 'Prieres exaucees',
      answered: 'Exaucee',
      remove: 'Supprimer',
      newRequest: 'Nouvelle intention de priere',
      requestPlaceholder: "Qu'apportes-tu devant Dieu ?",
      detailsPlaceholder: 'Plus de details (optionnel)',
      category: 'Categorie',
      sharePartner: 'Partager avec le partenaire',
      addRequestBtn: 'Ajouter',
      markAnswered: 'Priere exaucee!',
      testimonyPlaceholder: 'Comment a-t-elle ete exaucee? (optionnel)',
      markAnsweredBtn: 'Marquer comme exaucee',
      categories: {
        personal: 'Personnel',
        family: 'Famille',
        intercession: 'Intercession',
        guidance: 'Guidance',
        healing: 'Guerison',
        thanksgiving: 'Action de grace',
      },
    },

    // Money Planner
    money: {
      log: 'Journal',
      charts: 'Graphiques',
      budget: 'Budget',
      addEntry: 'Ajouter une entrée',
      export: 'Exporter',
      title: 'Titre',
      amount: 'Montant',
      category: 'Catégorie',
      date: 'Date',
      type: 'Type',
      income: 'Revenu',
      expense: 'Dépense',
      currency: 'Devise',
      noEntries: 'Aucune entrée pour cette période',
      expenses: 'Dépenses',
      
      // Budget
      setBudget: 'Définir le budget',
      setTotalBudget: 'Définir le budget total',
      totalBudget: 'Budget Total',
      remaining: 'Restant',
      spent: 'Dépensé',
      balance: 'Solde',
      spentTotal: 'Dépensé',
      savedTotal: 'Épargné',
      leftTotal: 'Reste',
      overBudget: 'Budget dépassé',
      nearLimit: 'Proche de la limite',
      week: 'Semaine',
      month: 'Mois',
      saveBudget: 'Enregistrer le budget',
      
      // Messages
      exportSuccess: 'Exporté avec succès',
      exportError: 'Aucune entrée à exporter',
      entriesExported: 'entrées exportées en CSV',
      deleteConfirm: 'Supprimer "{title}"?',
      deleteWarning: 'Cette action ne peut pas être annulée.',
      deleteSuccess: 'Entrée supprimée avec succès',
      addSuccess: '{type} ajouté avec succès',
      updateSuccess: 'Entrée mise à jour avec succès',
      fillAllFields: 'Remplis tous les champs',
      invalidAmount: 'Saisis un montant supérieur à 0',

      // Log / charts
      uncategorized: 'Sans catégorie',
      searchPlaceholder: 'Rechercher des entrées...',
      weekRange: 'du {start} au {end}',
      editEntry: "Modifier l'entrée",
      saveChanges: 'Enregistrer',
      year: 'Année',
      total: 'Total',
      noData: 'Aucune donnée',
      expensesInCategory: 'Dépenses dans la catégorie',
      incomeInCategory: 'Revenus dans la catégorie',
      categoryTotal: '{amount} au total',
      noEntriesInCategory: 'Rien trouvé pour cette catégorie sur la période choisie.',

      // Budget card
      categories: 'Catégories',
      set: 'Définir',
      left: 'Restant',
      overBy: 'Dépassé de',
      enterAmount: 'Saisir un montant',
      overAllocated: '{amount} alloué en trop entre les catégories',
      unallocated: '{amount} encore non alloué',
      fullyAllocated: 'Entièrement alloué',
      loadBudgetError: 'Impossible de charger le budget',
      saveBudgetError: "Impossible d'enregistrer le budget",

      // Categories
      manageCategories: 'Gérer les catégories',
      categoryAddError: "Impossible d'ajouter la catégorie",
      categoryUpdateError: 'Impossible de modifier la catégorie',
      categoryUpdated: 'Catégorie modifiée',
      categoryDeleteError: 'Impossible de supprimer la catégorie',
      categoryDeleted: 'Catégorie supprimée',
      categoryEntriesMoved: 'Les entrées existantes ont été déplacées vers Sans catégorie.',
    },
  },
}

export function TranslationProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en')

  useEffect(() => {
    // Load language preference from localStorage
    const savedLang = localStorage.getItem('app_language') as Language
    if (savedLang && (savedLang === 'en' || savedLang === 'fr')) {
      setLanguageState(savedLang)
    }
  }, [])

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang)
    try { localStorage.setItem('app_language', lang) } catch {}
    // Reminders sent by the server follow the app's language too
    import('@/lib/supabase/client')
      .then(async ({ createClient }) => {
        const supabase = createClient()
        const { data } = await supabase.auth.getUser()
        if (data.user && data.user.user_metadata?.language !== lang) await supabase.auth.updateUser({ data: { language: lang } })
      })
      .catch(() => { /* offline: synced on the next start */ })
  }, [])

  // Plain functions in lib (date labels and the like) follow the same language
  setAppLanguage(language)
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const tr = useCallback((text: string, vars?: Vars) => translate(language, text, vars), [language])

  const value: TranslationContextType = useMemo(() => ({
    language,
    setLanguage,
    t: translations[language],
    tr,
    locale: localeFor(language),
  }), [language, setLanguage, tr])

  return (
    <TranslationContext.Provider value={value}>
      {children}
    </TranslationContext.Provider>
  )
}

export function useTranslation() {
  const context = useContext(TranslationContext)
  if (context === undefined) {
    throw new Error('useTranslation must be used within a TranslationProvider')
  }
  return context
}
