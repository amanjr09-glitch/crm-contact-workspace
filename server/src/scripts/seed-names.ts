/**
 * The names the seed script draws from. About 240 first names and 330 last names give
 * roughly 80,000 different full names, so a list of contacts does not look like the
 * same person repeated. `words` splits a block of text into its words.
 */
const words = (text: string) => [...new Set(text.trim().split(/\s+/))];

export const FIRST_NAMES = words(`
  Aarav Abigail Adam Adebayo Aditi Adrian Ahmed Aiden Aisha Akira Alan Alejandro Alex
  Alice Alicia Amara Amelia Amir Amy Ana Ananya Andre Andrea Andrew Angela Anika Anita
  Anna Anthony Antonio Arjun Arturo Ashley Astrid Ava Ayesha Beatriz Ben Benjamin Bianca
  Bob Brandon Brian Bruno Camila Carl Carlos Carmen Carol Caroline Catherine Cedric
  Charles Charlotte Chen Chiara Chloe Chris Christina Claire Clara Connor Daisuke Dana
  Daniel Daniela David Deepak Diana Diego Dimitri Divya Dmitri Dylan Edward Elena Eli
  Elif Elijah Elizabeth Ella Emeka Emil Emily Emma Enrique Eric Erin Esther Ethan Eva
  Fatima Felix Fernando Finn Fiona Francesca Frank Freya Gabriel Gabriela Grace Greta
  Guillermo Hana Hannah Haruto Hassan Helen Henry Hugo Ian Ibrahim Imani Ines Ingrid
  Irene Isaac Isabel Isabella Ivan Jack Jacob Jamal James Jana Jasmine Javier Jay Jean
  Jennifer Jessica Jin Joanna Joao John Jonas Jorge Jose Joseph Josh Julia Julian Jun
  Karan Karen Karim Kate Kavya Keiko Kevin Khalid Kiran Kofi Kwame Kyle Lara Laura
  Layla Leah Lena Leo Leila Liam Lily Lin Linda Lisa Logan Louis Luca Lucas Lucia Luis
  Luna Madison Magnus Mai Malik Marco Marcus Maria Mariam Marie Mario Mark Marta Martin
  Mary Mateo Matthew Maya Megan Mei Meera Mia Michael Michelle Miguel Mila Min Mohammed
  Monica Nadia Naomi Natalie Nathan Neha Nia Nicolas Nikhil Nina Noah Nora Oliver Olivia
  Omar Oscar Pablo Patricia Paul Paula Pedro Peter Priya Rachel Rafael Rahul Raj Rana
  Rebecca Ren Ricardo Rina Robert Rohan Rosa Ruby Ryan Sahana Sam Samantha Samir Sana
  Sara Sarah Sean Sebastian Selin Sergio Shreya Simon Sofia Sophie Stefan Stella Steven
  Sunita Tanvi Tara Tariq Thomas Tim Tomas Uma Valentina Vanessa Victor Victoria Vikram
  Vivian Wei William Xavier Yara Yasmin Yuki Yusuf Zainab Zara Zoe
`);

export const LAST_NAMES = words(`
  Abbott Abdi Abe Adams Adeyemi Agarwal Aguilar Ahmed Akhtar Ali Allen Alvarez Andersen
  Anderson Aoki Arora Arslan Bailey Baker Banerjee Barnes Bauer Becker Bell Bennett
  Bergstrom Bhatt Bianchi Black Blanco Bose Boyd Bradley Brooks Brown Bruno Bryant
  Burke Butler Cabrera Campbell Campos Carter Castillo Castro Chan Chandra Chang Chavez
  Chen Cheng Choi Chowdhury Clark Cohen Cole Coleman Collins Colombo Conti Cook Cooper
  Costa Cox Cruz Cunningham Dang Das Davies Davis Delgado Demir Desai Diaz Dixon Dogan
  Dominguez Douglas Doyle Duarte Dubois Edwards Eklund Ellis Eriksson Espinoza Evans
  Farah Fernandez Ferrari Fischer Fisher Flores Fontaine Ford Foster Fox Fraser Fujita
  Gallagher Garcia Gill Gomez Gonzalez Gordon Graham Grant Gray Green Greene Griffin
  Gupta Gutierrez Haddad Hall Hamilton Hansen Harris Harrison Hart Hasan Hashimoto
  Hayes Henderson Hernandez Herrera Hill Hoang Hoffman Holmes Hossain Howard Huang
  Hughes Hunt Hussain Ibrahim Iglesias Inoue Ito Ivanov Iyer Jackson Jain James Jansen
  Jenkins Jensen Jimenez Johansson Johnson Jones Jordan Joshi Kahn Kang Kapoor Karlsson
  Kaya Kelly Kennedy Khan Kim Kimura King Klein Knight Kobayashi Koch Kowalski Kruger
  Kumar Kurt Lambert Larsen Laurent Lee Lewis Li Lim Lin Lindqvist Liu Long Lopez
  Lund Luo Ma MacDonald Mahmoud Malik Marshall Martin Martinez Mason Matsumoto Mehta
  Mendoza Menon Meyer Miller Mishra Mitchell Miyazaki Mohamed Molina Moore Morales
  Moreno Morgan Mori Morris Mukherjee Muller Murphy Murray Myers Nair Nakamura Navarro
  Nelson Neumann Ng Nguyen Nielsen Nowak Nunez Obi Okafor Okonkwo Olsen Ong Ortiz
  Osei Owens Ozturk Palmer Pandey Park Parker Patel Paul Pereira Perez Perry Peters
  Petrov Pham Phillips Pillai Popov Powell Price Qureshi Rahman Ramirez Ramos Rao
  Reddy Reed Reyes Reynolds Ricci Richards Richardson Rivera Roberts Robinson Rodriguez
  Rogers Romano Romero Rossi Ruiz Russell Ryan Saito Salazar Sanchez Sanders Santos
  Sato Schmidt Schneider Schulz Scott Shah Sharma Shaw Shin Silva Simmons Singh Smith
  Soto Stewart Stone Sullivan Suzuki Takahashi Tan Tanaka Taylor Thomas Thompson Torres
  Tran Turner Usman Valdez Vargas Vasquez Verma Wagner Walker Wallace Wang Ward Watanabe
  Watson Weber Wells White Williams Wilson Wolf Wong Wood Wright Wu Xu Yadav Yamamoto
  Yang Yilmaz Young Yu Zhang Zhao Zhou Zimmerman
`);
