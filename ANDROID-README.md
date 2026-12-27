# Garchive sur Android

Le dossier `android/` contient une application Android native très légère qui affiche les fichiers web du wiki dans une WebView sécurisée. Les fichiers HTML/CSS/JS sont embarqués dans l'application ; Supabase et la bibliothèque Supabase JS restent des services distants et nécessitent Internet.

## Générer l'APK

La compilation locale nécessite Android Studio / Android SDK, Java 17 et Gradle. Le moyen le plus simple est GitHub Actions :

1. Envoyer ce dépôt modifié sur GitHub.
2. Ouvrir l'onglet **Actions** du dépôt.
3. Lancer **Build Android APK** avec **Run workflow** (ou pousser un commit touchant `android/`).
4. Ouvrir l'exécution terminée et télécharger l'artifact **Garchive-debug-apk**.
5. Extraire `app-debug.apk` et l'installer sur Android. Autoriser l'installation depuis cette source si Android le demande.

Cette version est une APK de débogage installable, non signée pour publication Play Store.

## À savoir

- Connexion Internet requise pour Supabase et les ressources CDN.
- Le sélecteur de fichiers Android est pris en charge pour les imports.
- Les liens externes s'ouvrent dans le navigateur.
- Les téléchargements générés côté navigateur (notamment certains exports Blob) peuvent dépendre du comportement de WebView et ne sont pas garantis dans cette première version.
