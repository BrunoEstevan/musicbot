export const pushToGenres = (text: string, genres: string[] = []) => {
     const textLower = text.toLowerCase();  
    // Pop
   if (/\b(pop|k-pop|kpop|j-pop|jpop)\b/i.test(textLower)) genres.push('pop');
   
   // Rock/Metal
   if (/\b(rock|metal|punk|alternative|indie|grunge|hard rock|heavy metal)\b/i.test(textLower)) genres.push('rock');
   
   // Hip Hop/Rap
   if (/\b(hip hop|hip-hop|rap|trap|drill)\b/i.test(textLower)) genres.push('hiphop');
   
   // R&B/Soul
   if (/\b(r&b|r & b|rnb|soul|neo-soul|neo soul)\b/i.test(textLower)) genres.push('rnb') || genres.push('R&B');
    
   // Electronic
   if (/\b(edm|electronic|house|techno|dubstep|trance|dnb|drum and bass|electro)\b/i.test(textLower)) genres.push('electronic');
   
   // Jazz/Blues
   if (/\b(jazz|blues|swing|bebop)\b/i.test(textLower)) genres.push('jazz');
   
   // Classical
   if (/\b(classical|orchestra|symphony|concerto|sonata)\b/i.test(textLower)) genres.push('classical');
   
   // Country
   if (/\b(country|folk|bluegrass|americana)\b/i.test(textLower)) genres.push('country');
   
   // Latin
   if (/\b(reggaeton|latin|salsa|bachata|merengue|cumbia|samba|bossa nova)\b/i.test(textLower)) genres.push('latin');
   
   // Funk/Disco
   if (/\b(funk|disco|boogie|groove)\b/i.test(textLower)) genres.push('funk');
   
   // Reggae
   if (/\b(reggae|dancehall|ska|dub)\b/i.test(textLower)) genres.push('reggae');
   
   return genres;
}