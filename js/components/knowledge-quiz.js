const questions = [
  {
    question: 'Which of the following whiskies is from Japan?',
    options: ['Jim Beam', 'Glenlivet', 'Nikka'],
    answer: 2,
    explanation: 'Nikka is a Japanese whisky brand.'
  },
  {
    question: 'Which of these is a red wine grape?',
    options: ['Chardonnay', 'Riesling', 'Merlot'],
    answer: 2,
    explanation: 'Merlot is a red wine grape variety.'
  },
  {
    question: 'What is the primary grain in bourbon?',
    options: ['Corn', 'Rice', 'Barley'],
    answer: 0,
    explanation: 'Bourbon requires at least 51% corn.'
  },
  {
    question: 'Which spirit is traditionally used in a Negroni?',
    options: ['Vodka', 'Gin', 'Rum'],
    answer: 1,
    explanation: 'A classic Negroni uses gin, Campari and sweet vermouth.'
  },
  {
    question: 'Which country is Champagne originally from?',
    options: ['Italy', 'Spain', 'France'],
    answer: 2,
    explanation: 'Champagne comes from the Champagne region of France.'
  },
  {
    question: 'Which country does not usually produce wine?',
    options: ['USA', 'China', 'Scotland'],
    answer: 2,
    explanation: 'Scotland is not typically known for wine production.'
  },
  {
    question: 'Which spirit is traditionally used in a Mojito?',
    options: ['Vodka', 'Gin', 'Rum'],
    answer: 2,
    explanation: 'A classic Mojito uses rum, lime juice, and mint.'
  },
  {
    question: 'Which is not the purpose to shake a cocktail?',
    options: ['Mixing', 'Chilling', 'Carbonating'],
    answer: 2,
    explanation: 'You shake a cocktail primarily to mix, chill, dilute, and aerate it.'
  },
  {
    question: 'What is the primary grain in sake?',
    options: ['Rice', 'Corn', 'Barley'],
    answer: 0,
    explanation: 'Sake is primarily made from rice.'
  },
  {
    question: 'Which wood is traditionally used for whisky barrels?',
    options: ['Pine', 'Oak', 'Bamboo'],
    answer: 1,
    explanation: 'Oak contributes flavors such as vanilla and spice.'
  }
    
];

export function hasPassedQuiz() {
  return localStorage.getItem('connoisseurPassed') === 'true';
}

export function unlockContributions() {
  localStorage.setItem('connoisseurPassed', 'true');
}


export function showQuiz(titleElement, bodyElement, onPass) {
  let currentQuestion = 0;
  let score = 0;

  const shuffled = [...questions];

  for (let index = shuffled.length - 1; index > 0; index--) {
    const random = Math.floor(Math.random() * (index + 1));

    [shuffled[index], shuffled[random]] =
      [shuffled[random], shuffled[index]];
  }

  const selectedQuestions = shuffled.slice(0, 3);

  function renderQuestion() {
    const question = selectedQuestions[currentQuestion];

    titleElement.textContent = 'The Connoisseur Challenge';

    bodyElement.innerHTML = `
      <div class="quiz-container">

        <p class="quiz-progress">
          Question ${currentQuestion + 1} of 3
        </p>

        <progress value="${currentQuestion + 1}" max="3">
        </progress>

        <h3 class="quiz-question">
          ${question.question}
        </h3>

        <div class="quiz-options">
          ${question.options.map((option, index) => `
            <button
              type="button"
              class="quiz-option"
              data-index="${index}">
              ${option}
            </button>
          `).join('')}
        </div>

        <p id="quiz-feedback" aria-live="polite"></p>

        <button
          type="button"
          id="quiz-next"
          class="btn btn-primary"
          disabled>
          ${currentQuestion === 2 ? 'See Results' : 'Next Question'}
        </button>

      </div>
    `;

    const options = bodyElement.querySelectorAll('.quiz-option');
    const feedback = bodyElement.querySelector('#quiz-feedback');
    const nextButton = bodyElement.querySelector('#quiz-next');

    options.forEach((button) => {
      button.addEventListener('click', () => {
        const selected = Number(button.dataset.index);

        options.forEach((option) => {
          option.disabled = true;
        });

        if (selected === question.answer) {
          score++;
          button.classList.add('correct');

          feedback.textContent =
            'Correct! ' + question.explanation;
        } else {
          button.classList.add('incorrect');

          options[question.answer].classList.add('correct');

          feedback.textContent =
            'Not quite. ' + question.explanation;
        }

        nextButton.disabled = false;
      });
    });

    nextButton.addEventListener('click', () => {
      currentQuestion++;

      if (currentQuestion < selectedQuestions.length) {
        renderQuestion();
      } else {
        showResults();
      }
    });
  }

  function showResults() {
    const passed = score >= 2;

    titleElement.textContent = passed
      ? 'Challenge Passed!'
      : 'Almost There!';

    bodyElement.innerHTML = `
      <div class="quiz-results">

        <h2>${score} / 3</h2>

        <p>
          ${passed
            ? 'You can now recommend your favorite bars!'
            : 'Score at least 2 out of 3 to unlock contributions.'}
        </p>

        <button
          type="button"
          id="quiz-result-btn"
          class="btn btn-primary">
          ${passed ? 'Recommend a Bar' : 'Try Again'}
        </button>

      </div>
    `;

    if (passed) {
      unlockContributions();
    }

    bodyElement.querySelector('#quiz-result-btn')
      .addEventListener('click', () => {
        if (passed) {
          onPass();
        } else {
          showQuiz(titleElement, bodyElement, onPass);
        }
      });
  }

  renderQuestion();
}