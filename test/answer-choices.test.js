import assert from 'node:assert/strict';
import test from 'node:test';
import { findAnswerChoices, hasInlineChoices, questionStarts, sectionHeading } from '../src/detection.js';

function classify(entries, context, choiceQuestions = new Set()) {
  const lines = entries.map(([text, x = 54, top], index) => ({ text, x, top: top ?? 80 + index * 20 }));
  const choices = findAnswerChoices(lines, context, choiceQuestions);
  return {
    choices: [...choices].map(({ text }) => text),
    starts: questionStarts(lines, 612, 792, choices).map(({ text }) => text),
    multipleChoice: [...choiceQuestions].map(({ text }) => text),
  };
}

test('keeps a two-column lowercase answer list with the stem', () => {
  const result = classify([
    ['1. What is the value of x?'],
    ['(a) 2', 70, 100],
    ['(b) 3', 202, 100],
    ['(c) 4', 70, 120],
    ['(d) 5', 202, 120],
    ['2. Solve for y.', 54, 144],
  ]);
  assert.deepEqual(result.choices, ['(a) 2', '(b) 3', '(c) 4', '(d) 5']);
  assert.deepEqual(result.starts, ['1. What is the value of x?', '2. Solve for y.']);
  assert.deepEqual(result.multipleChoice, ['1. What is the value of x?']);
});

test('keeps real written subquestions after a multiple-choice list', () => {
  const result = classify([
    ['1. Select the correct answer.'],
    ['(a) 4', 72],
    ['(b) 6', 72],
    ['(a) Explain how you selected your answer.', 72],
    ['(b) Show your calculation.', 72],
  ]);
  assert.deepEqual(result.choices, ['(a) 4', '(b) 6']);
  assert.deepEqual(result.starts, [
    '1. Select the correct answer.',
    '(a) Explain how you selected your answer.',
    '(b) Show your calculation.',
  ]);
});

test('recognizes action phrases as answers to an explicit choice prompt', () => {
  const result = classify([
    ['1. Which of the following is the best next step?'],
    ['(a) Calculate the area.', 72],
    ['(b) Find the perimeter.', 72],
  ]);
  assert.deepEqual(result.choices, ['(a) Calculate the area.', '(b) Find the perimeter.']);
  assert.deepEqual(result.starts, ['1. Which of the following is the best next step?']);
});

test('recognizes indented numeric choices and keeps the following numbered question', () => {
  const result = classify([
    ['Section A: Multiple choice'],
    ['1. Which number is prime?'],
    ['1) 12', 80],
    ['2) 13', 80],
    ['3) 14', 80],
    ['2. Which number is odd?'],
  ]);
  assert.deepEqual(result.choices, ['1) 12', '2) 13', '3) 14']);
  assert.deepEqual(result.starts, ['1. Which number is prime?', '2. Which number is odd?']);
});

test('uses the previous page to recognize continued choices', () => {
  const context = {};
  classify([
    ['1. Choose the best answer.'],
    ['(a) 4', 72],
    ['(b) 6', 72],
  ], context);
  const result = classify([
    ['(c) 8', 72],
    ['2. Explain your reasoning.'],
    ['(a) Find an example.', 72],
    ['(b) Sketch the result.', 72],
  ], context);
  assert.deepEqual(result.choices, ['(c) 8']);
  assert.deepEqual(result.starts, ['2. Explain your reasoning.', '(a) Find an example.', '(b) Sketch the result.']);
});

test('recognizes inline options in an otherwise eligible math line', () => {
  assert.equal(hasInlineChoices('2. Select one. (A) x^2 (B) 2x'), true);
  assert.equal(hasInlineChoices('2. Select one. (a) x^2 (b) 2x'), true);
  assert.equal(hasInlineChoices('2. Select the answer. 1) x^2 2) 2x'), true);
  assert.equal(hasInlineChoices('2. In part (a), evaluate x^2'), false);
  assert.equal(hasInlineChoices('2. (a) Find the area. (b) Explain why.'), false);
});

test('recognizes inclusive question ranges and skips section and document information', () => {
  const result = classify([
    ['MATH 136 Final Exam'],
    ['Show your work for each question.'],
    ['1. General Instructions'],
    ['Questions 1–2 are multiple-choice questions'],
    ['1. Which number is prime?'],
    ['2. Pick a square number.'],
    ['3. Explain your reasoning.'],
    ['Questions 4 - 5 are long answer questions'],
    ['4. (a) Find a basis.'],
    ['(b) Find a different basis.', 70],
  ]);
  assert.deepEqual(result.starts, [
    '1. Which number is prime?', '2. Pick a square number.', '3. Explain your reasoning.',
    '4. (a) Find a basis.', '(b) Find a different basis.',
  ]);
  assert.deepEqual(result.multipleChoice, ['1. Which number is prime?', '2. Pick a square number.']);
  assert.deepEqual(sectionHeading('Questions 4 - 5 are long answer questions'), { kind: 'written', from: 4, to: 5 });
});

test('keeps requests for a true-or-false explanation as written prompts', () => {
  const result = classify([
    ['1. True or false: every basis spans the space.'],
    ['2. State whether the claim is true or false. Justify your answer.'],
    ['3. Prove that one of the statements must be true or false.'],
  ]);
  assert.equal(result.starts.length, 3);
  assert.deepEqual(result.multipleChoice, ['1. True or false: every basis spans the space.']);
});
