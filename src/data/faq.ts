export const FAQ: { q: string; a: string; home?: boolean }[] = [
  { q: '¿Los perfumes son originales?', a: 'Sí. Trabajamos solo con frascos originales y sellados. Los decants se fraccionan de esos mismos frascos, sin diluir ni alterar la fragancia.', home: true },
  { q: '¿Qué es un decant?', a: 'Una porción de la fragancia original, de 3 o 5 ml, en un atomizador de vidrio sellado y etiquetado con nombre, volumen y lote. Es ideal para probar en piel, viajar o rotar entre varios perfumes.', home: true },
  { q: '¿Cuánto dura un decant de 3 ml?', a: 'Rinde alrededor de 60 atomizaciones: una a dos semanas de uso diario, según cuánto apliques. El de 5 ml rinde unas 80.', home: true },
  { q: '¿Cuánto tarda el envío?', a: 'Preparamos tu pedido en 24 a 48 horas hábiles y lo enviamos con Shalom a todo el Perú, con número de seguimiento; llega en 2 a 3 días más. El envío cuesta entre S/ 10 y S/ 25 según el destino, y es gratis en compras de más de S/ 300.', home: true },
  { q: '¿Cómo pago?', a: 'Con Yape, Plin, tarjeta de crédito o débito mediante enlace de pago, o en cuotas con Powerpay. Coordinamos el pago por WhatsApp.' },
  { q: '¿Puedo devolver un producto?', a: 'Sí: un frasco sellado, sin abrir y en su empaque original, dentro de los 7 días de recibirlo; el envío de la devolución lo paga el cliente. Los decants y los frascos abiertos solo se aceptan si tienen una falla de origen.' },
];

export const faqJsonLd = (items = FAQ) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});
