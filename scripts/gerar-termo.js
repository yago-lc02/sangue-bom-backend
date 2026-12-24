// Gera public/termo-autorizacao.pdf (RN001/RN012). Uso: npm run termo:gerar
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

const destino = path.join(import.meta.dirname, '..', 'public', 'termo-autorizacao.pdf');
const doc = new PDFDocument({
  size: 'A4', margin: 60,
  info: { Title: 'Termo de Autorização para Doação de Sangue - 16 e 17 anos', Author: 'Sangue Bom' },
});
doc.pipe(createWriteStream(destino));

const linha = '_'.repeat(38);
doc.font('Helvetica-Bold').fontSize(15).fillColor('#B71C1C')
  .text('TERMO DE AUTORIZAÇÃO PARA DOAÇÃO DE SANGUE', { align: 'center' });
doc.fontSize(11).fillColor('#444').text('Doadores de 16 e 17 anos', { align: 'center' }).moveDown(2);

doc.font('Helvetica').fontSize(11).fillColor('#000');
const paragrafo = (texto) => doc.text(texto, { align: 'justify', lineGap: 6 }).moveDown();
paragrafo(`Eu, ${linha}${linha}, documento de identidade nº ${'_'.repeat(20)}, CPF nº ${'_'.repeat(20)}, `
  + `telefone ${'_'.repeat(20)}, na condição de responsável legal, autorizo o(a) menor `
  + `${linha}${linha}, nascido(a) em ____/____/________, documento de identidade nº ${'_'.repeat(20)}, `
  + 'a realizar doação voluntária de sangue no Hemocentro Regional de Rio Verde - GO.');
paragrafo('Declaro estar ciente de que a doação é voluntária e não remunerada (Lei nº 10.205/2001), de que o(a) '
  + 'menor passará por triagem presencial e de que a equipe de saúde pode recusar a doação para proteger '
  + 'o doador ou o receptor.');
paragrafo('Este termo deve ser entregue no atendimento, assinado e acompanhado de documento oficial com foto '
  + 'do(a) menor e de documento do responsável legal.');
doc.moveDown().text('Rio Verde - GO, ______ de ____________________ de __________.').moveDown(4);
doc.text(linha, { align: 'center' }).text('Assinatura do responsável legal', { align: 'center' });
doc.moveDown(4).fontSize(8).fillColor('#555').text(
  'Modelo acadêmico do projeto Sangue Bom (TFC - UniRV). Antes do uso real, deve ser validado pelo Hemocentro.',
  { align: 'center' },
);
doc.end();
